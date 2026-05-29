import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { chatComplete } from "./ai-router.server";

async function ensureMember(workspaceId: string, userId: string) {
  const { data } = await supabaseAdmin
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("Not a workspace member.");
  return data.role as "owner" | "admin" | "editor" | "approver";
}

export const getBrandProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureMember(data.workspaceId, context.userId);
    const { data: row } = await supabaseAdmin
      .from("workspace_brand_profile")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    return row ?? null;
  });

const SaveSchema = z.object({
  workspaceId: z.string().uuid(),
  niche: z.string().max(500).optional().nullable(),
  audience: z.string().max(1000).optional().nullable(),
  region: z.string().max(100).optional().nullable(),
  languages: z.array(z.string().min(2).max(10)).max(10).optional(),
  voice_adjectives: z.array(z.string().min(1).max(40)).max(20).optional(),
  things_to_avoid: z.string().max(2000).optional().nullable(),
  brand_color: z.string().max(20).optional().nullable(),
  voice_summary: z.string().max(4000).optional().nullable(),
  sample_posts: z.array(z.object({ text: z.string().max(2000) })).max(20).optional(),
});

export const saveBrandProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SaveSchema.parse(d))
  .handler(async ({ data, context }) => {
    const role = await ensureMember(data.workspaceId, context.userId);
    if (role !== "owner" && role !== "admin" && role !== "editor" && role !== "approver") {
      throw new Error("Insufficient permissions.");
    }
    const { workspaceId, ...rest } = data;
    const payload: any = { workspace_id: workspaceId, ...rest };
    const { error } = await supabaseAdmin
      .from("workspace_brand_profile")
      .upsert(payload, { onConflict: "workspace_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const analyzeBrandVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      samples: z.array(z.string().min(1).max(2000)).min(1).max(10),
      niche: z.string().max(500).optional(),
      audience: z.string().max(1000).optional(),
      adjectives: z.array(z.string()).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureMember(data.workspaceId, context.userId);

    const sampleText = data.samples.map((s, i) => `Post ${i + 1}:\n${s}`).join("\n\n---\n\n");
    const ctxLines: string[] = [];
    if (data.niche) ctxLines.push(`Niche: ${data.niche}`);
    if (data.audience) ctxLines.push(`Target audience: ${data.audience}`);
    if (data.adjectives?.length) ctxLines.push(`Desired voice adjectives: ${data.adjectives.join(", ")}`);

    const r = await chatComplete({
      workspaceId: data.workspaceId,
      feature: "voice",
      messages: [
        {
          role: "system",
          content:
            "You are a brand voice analyst. Read sample social posts and produce a concise voice profile (5-8 sentences) covering: tone, sentence length tendencies, emoji and hashtag usage, formality level, signature phrases or patterns, and what the brand consistently does NOT do. Be specific and actionable so another writer could mimic the voice. No preamble, no headings.",
        },
        {
          role: "user",
          content: `${ctxLines.join("\n")}\n\nSample posts:\n\n${sampleText}`.trim(),
        },
      ],
    });

    if (!r.ok) return { ok: false as const, error: r.error };
    return { ok: true as const, summary: r.text ?? "" };
  });
