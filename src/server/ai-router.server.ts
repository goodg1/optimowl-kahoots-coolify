// Unified AI router. Resolves provider config per workspace+feature,
// then calls the appropriate gateway. Always falls back to Lovable AI.

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { decryptKey } from "./byok/crypto.server";

export type AIFeature =
  | "composer"
  | "rewrite"
  | "hashtags"
  | "image"
  | "calendar"
  | "voice";

export type Provider = "lovable" | "openai" | "anthropic" | "google" | "openrouter" | "custom";

interface ResolvedConfig {
  provider: Provider;
  apiKey: string;
  baseUrl: string;
  model: string;
  source: "lovable" | "byok";
}

const DEFAULT_MODELS: Record<Provider, string> = {
  lovable: "google/gemini-2.5-flash",
  openai: "gpt-5-mini",
  anthropic: "claude-sonnet-4-5",
  google: "gemini-2.5-flash",
  openrouter: "google/gemini-2.5-flash",
  custom: "gpt-4o-mini",
};

const PROVIDER_BASE_URLS: Record<Provider, string> = {
  lovable: "https://ai.gateway.lovable.dev/v1",
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  google: "https://generativelanguage.googleapis.com/v1beta/openai",
  openrouter: "https://openrouter.ai/api/v1",
  custom: "",
};

export async function resolveAIConfig(
  workspaceId: string,
  feature: AIFeature,
): Promise<ResolvedConfig> {
  const lovableKey = process.env.LOVABLE_API_KEY;

  // Default — Lovable AI.
  const fallback: ResolvedConfig = {
    provider: "lovable",
    apiKey: lovableKey ?? "",
    baseUrl: PROVIDER_BASE_URLS.lovable,
    model: DEFAULT_MODELS.lovable,
    source: "lovable",
  };

  if (!workspaceId) return fallback;

  const { data } = await supabaseAdmin
    .from("workspace_ai_settings")
    .select("provider, encrypted_api_key, key_iv, base_url, default_model, feature_overrides")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (!data || data.provider === "lovable" || !data.encrypted_api_key || !data.key_iv) {
    // Check for a per-feature override even without a key (for forcing lovable model)
    return fallback;
  }

  // Per-feature override format: { feature: "provider/model" } or "model"
  const overrides = (data.feature_overrides ?? {}) as Record<string, string>;
  let model = data.default_model || DEFAULT_MODELS[data.provider as Provider];
  if (overrides[feature]) {
    model = overrides[feature];
  }

  let apiKey = "";
  try {
    apiKey = decryptKey(data.encrypted_api_key, data.key_iv);
  } catch (e) {
    console.error("[ai-router] Failed to decrypt key, falling back to Lovable AI", e);
    return fallback;
  }

  return {
    provider: data.provider as Provider,
    apiKey,
    baseUrl: data.base_url || PROVIDER_BASE_URLS[data.provider as Provider],
    model,
    source: "byok",
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  workspaceId: string;
  feature: AIFeature;
  messages: ChatMessage[];
  model?: string; // override
  tools?: any[];
  toolChoice?: any;
  temperature?: number;
}

export interface ChatResult {
  ok: boolean;
  text?: string;
  toolCall?: { name: string; arguments: any };
  source: "lovable" | "byok";
  provider: Provider;
  model: string;
  error?: string;
}

export async function chatComplete(opts: ChatOptions): Promise<ChatResult> {
  const cfg = await resolveAIConfig(opts.workspaceId, opts.feature);
  const model = opts.model ?? cfg.model;

  if (!cfg.apiKey) {
    return {
      ok: false,
      source: cfg.source,
      provider: cfg.provider,
      model,
      error: "AI is not configured. Add LOVABLE_API_KEY or configure a BYOK provider.",
    };
  }

  // Anthropic uses a different request shape; for v1 we route Anthropic through their
  // own OpenAI-compatible endpoint via /v1/messages translation. To keep things simple
  // and consistent, we use OpenAI-compatible APIs everywhere except Anthropic.
  if (cfg.provider === "anthropic") {
    return chatAnthropic(cfg, model, opts);
  }

  const body: any = {
    model,
    messages: opts.messages,
    ...(opts.temperature != null ? { temperature: opts.temperature } : {}),
    ...(opts.tools ? { tools: opts.tools } : {}),
    ...(opts.toolChoice ? { tool_choice: opts.toolChoice } : {}),
  };

  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (res.status === 429) {
    return { ok: false, source: cfg.source, provider: cfg.provider, model, error: "Rate limited. Try again in a moment." };
  }
  if (res.status === 402) {
    return { ok: false, source: cfg.source, provider: cfg.provider, model, error: "AI credits exhausted. Add credits or configure your own API key." };
  }
  if (res.status === 401 || res.status === 403) {
    return { ok: false, source: cfg.source, provider: cfg.provider, model, error: "AI provider rejected the API key. Check your BYOK settings." };
  }
  if (!res.ok) {
    const t = await res.text();
    return { ok: false, source: cfg.source, provider: cfg.provider, model, error: `AI error (${res.status}): ${t.slice(0, 200)}` };
  }

  const j = await res.json();
  const msg = j.choices?.[0]?.message;
  const toolCalls = msg?.tool_calls?.[0];
  if (toolCalls?.function) {
    let args: any = {};
    try { args = JSON.parse(toolCalls.function.arguments ?? "{}"); } catch { /* ignore */ }
    return {
      ok: true,
      source: cfg.source,
      provider: cfg.provider,
      model,
      text: msg?.content ?? "",
      toolCall: { name: toolCalls.function.name, arguments: args },
    };
  }

  return {
    ok: true,
    source: cfg.source,
    provider: cfg.provider,
    model,
    text: (msg?.content ?? "").trim(),
  };
}

async function chatAnthropic(cfg: ResolvedConfig, model: string, opts: ChatOptions): Promise<ChatResult> {
  // Convert system messages to Anthropic's `system` field.
  const system = opts.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const messages = opts.messages.filter((m) => m.role !== "system");

  const body: any = {
    model,
    max_tokens: 2048,
    system: system || undefined,
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
  };

  if (opts.tools) {
    body.tools = opts.tools.map((t: any) => ({
      name: t.function?.name ?? t.name,
      description: t.function?.description ?? t.description,
      input_schema: t.function?.parameters ?? t.input_schema,
    }));
  }

  const res = await fetch(`${cfg.baseUrl}/messages`, {
    method: "POST",
    headers: {
      "x-api-key": cfg.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const t = await res.text();
    return { ok: false, source: cfg.source, provider: cfg.provider, model, error: `Anthropic error (${res.status}): ${t.slice(0, 200)}` };
  }
  const j = await res.json();
  const textBlock = j.content?.find((c: any) => c.type === "text");
  const toolBlock = j.content?.find((c: any) => c.type === "tool_use");
  if (toolBlock) {
    return {
      ok: true,
      source: cfg.source,
      provider: cfg.provider,
      model,
      text: textBlock?.text ?? "",
      toolCall: { name: toolBlock.name, arguments: toolBlock.input ?? {} },
    };
  }
  return {
    ok: true,
    source: cfg.source,
    provider: cfg.provider,
    model,
    text: (textBlock?.text ?? "").trim(),
  };
}

// Image generation. Only supported via Lovable AI (Gemini image) for now; other providers
// would need provider-specific image endpoints. Always uses Lovable AI regardless of BYOK.
export async function generateImage(prompt: string): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  if (!LOVABLE_API_KEY) {
    return { ok: false, error: "Image generation requires Lovable AI to be configured." };
  }
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-image",
      messages: [{ role: "user", content: `Generate a high-quality social media image: ${prompt}` }],
      modalities: ["image", "text"],
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    return { ok: false, error: `Image gen failed (${res.status}): ${t.slice(0, 200)}` };
  }
  const j = await res.json();
  const url = j.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!url) return { ok: false, error: "No image returned." };
  return { ok: true, dataUrl: url };
}

// Fetch brand voice context for prompt injection.
export async function getBrandVoiceContext(workspaceId: string): Promise<string> {
  const { data } = await supabaseAdmin
    .from("workspace_brand_profile")
    .select("niche, audience, voice_summary, things_to_avoid, voice_adjectives")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!data) return "";
  const parts: string[] = [];
  if (data.niche) parts.push(`Niche: ${data.niche}.`);
  if (data.audience) parts.push(`Audience: ${data.audience}.`);
  if (data.voice_adjectives?.length) parts.push(`Voice adjectives: ${data.voice_adjectives.join(", ")}.`);
  if (data.voice_summary) parts.push(`Brand voice: ${data.voice_summary}`);
  if (data.things_to_avoid) parts.push(`Avoid: ${data.things_to_avoid}`);
  if (!parts.length) return "";
  return `\n\nBrand context:\n${parts.join("\n")}`;
}
