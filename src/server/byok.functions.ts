import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptKey, maskKey } from "./byok/crypto.server";

const PROVIDERS = ["lovable", "openai", "anthropic", "google", "openrouter", "custom"] as const;

async function ensureAdmin(workspaceId: string, userId: string) {
  const { data } = await supabaseAdmin
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data || (data.role !== "owner" && data.role !== "admin")) {
    throw new Error("Only workspace owners or admins can manage AI settings.");
  }
}

export const getAISettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(data.workspaceId, context.userId);
    const { data: row } = await supabaseAdmin
      .from("workspace_ai_settings")
      .select("provider, base_url, default_model, key_hint, feature_overrides, last_tested_at, last_test_ok, encrypted_api_key")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    return {
      provider: (row?.provider as typeof PROVIDERS[number] | undefined) ?? "lovable",
      base_url: row?.base_url ?? "",
      default_model: row?.default_model ?? "",
      key_hint: row?.key_hint ?? null,
      has_key: !!row?.encrypted_api_key,
      feature_overrides: (row?.feature_overrides as Record<string, string>) ?? {},
      last_tested_at: row?.last_tested_at ?? null,
      last_test_ok: row?.last_test_ok ?? null,
    };
  });

export const saveAISettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      provider: z.enum(PROVIDERS),
      apiKey: z.string().optional(), // empty/undefined = keep existing
      baseUrl: z.string().max(500).optional().default(""),
      defaultModel: z.string().max(200).optional().default(""),
      featureOverrides: z.record(z.string(), z.string()).optional().default({}),
      clearKey: z.boolean().optional().default(false),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(data.workspaceId, context.userId);

    const update: any = {
      workspace_id: data.workspaceId,
      provider: data.provider,
      base_url: data.baseUrl || null,
      default_model: data.defaultModel || null,
      feature_overrides: data.featureOverrides ?? {},
    };

    if (data.clearKey) {
      update.encrypted_api_key = null;
      update.key_iv = null;
      update.key_hint = null;
    } else if (data.apiKey && data.apiKey.trim().length > 0) {
      const { ciphertext, iv } = encryptKey(data.apiKey.trim());
      update.encrypted_api_key = ciphertext;
      update.key_iv = iv;
      update.key_hint = maskKey(data.apiKey.trim());
    }

    const { error } = await supabaseAdmin
      .from("workspace_ai_settings")
      .upsert(update, { onConflict: "workspace_id" });
    if (error) throw new Error(error.message);

    return { ok: true };
  });

export const testAISettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(data.workspaceId, context.userId);
    const { chatComplete } = await import("./ai-router.server");
    const r = await chatComplete({
      workspaceId: data.workspaceId,
      feature: "composer",
      messages: [
        { role: "system", content: "Reply with the single word: pong." },
        { role: "user", content: "ping" },
      ],
    });
    await supabaseAdmin
      .from("workspace_ai_settings")
      .update({ last_tested_at: new Date().toISOString(), last_test_ok: r.ok })
      .eq("workspace_id", data.workspaceId);
    return r.ok
      ? { ok: true, message: `Connected via ${r.provider} (${r.model})` }
      : { ok: false, message: r.error ?? "Test failed." };
  });
