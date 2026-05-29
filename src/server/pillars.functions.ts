import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chatComplete, getBrandVoiceContext } from "./ai-router.server";

const PillarSchema = z.object({
  id: z.string().uuid().optional(),
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(60),
  description: z.string().max(500).optional().nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#6366f1"),
  icon: z.string().max(40).optional().nullable(),
  target_percentage: z.number().int().min(0).max(100).default(0),
  position: z.number().int().min(0).default(0),
});

export const upsertPillar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => PillarSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const row = {
      workspace_id: data.workspaceId,
      name: data.name,
      description: data.description ?? null,
      color: data.color,
      icon: data.icon ?? null,
      target_percentage: data.target_percentage,
      position: data.position,
    };
    if (data.id) {
      const { data: out, error } = await supabase
        .from("content_pillars")
        .update(row)
        .eq("id", data.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return { ok: true as const, pillar: out };
    }
    const { data: out, error } = await supabase
      .from("content_pillars")
      .insert(row)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { ok: true as const, pillar: out };
  });

export const deletePillar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("content_pillars").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const reorderPillars = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      ordered: z.array(z.string().uuid()),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    await Promise.all(
      data.ordered.map((id, idx) =>
        supabase.from("content_pillars").update({ position: idx }).eq("id", id),
      ),
    );
    return { ok: true as const };
  });

export const suggestPillars = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ workspaceId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data }) => {
    const brandCtx = await getBrandVoiceContext(data.workspaceId);
    const system =
      "You are a content strategist. Propose 5 content pillars (recurring themes) for this brand. " +
      "Return STRICT JSON only — an array of objects: [{name, description, color, target_percentage}]. " +
      "Colors should be tasteful hex codes. target_percentage values must sum to 100.";
    const user =
      "Suggest 5 distinct content pillars covering education, social proof, behind-the-scenes, product, and community angles relevant to this brand. " +
      "Each name <= 3 words. Each description <= 90 chars.";
    const r = await chatComplete({
      workspaceId: data.workspaceId,
      feature: "composer",
      messages: [
        { role: "system", content: system + brandCtx },
        { role: "user", content: user },
      ],
    });
    if (!r.ok) return { ok: false as const, error: r.error ?? "AI failed" };
    const text = (r.text ?? "").trim();
    const jsonStart = text.indexOf("[");
    const jsonEnd = text.lastIndexOf("]");
    if (jsonStart === -1 || jsonEnd === -1) return { ok: false as const, error: "Could not parse AI response" };
    try {
      const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1));
      const Schema = z.array(z.object({
        name: z.string(),
        description: z.string().optional().default(""),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#6366f1"),
        target_percentage: z.number().int().min(0).max(100).optional().default(20),
      }));
      const suggestions = Schema.parse(parsed);
      return { ok: true as const, suggestions };
    } catch (e: any) {
      return { ok: false as const, error: e.message ?? "Parse error" };
    }
  });

const CategorizationSchema = z.object({
  postId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  pillarIds: z.array(z.string().uuid()).max(8),
  tags: z.array(z.string().min(1).max(40)).max(8),
});

export const savePostCategorization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => CategorizationSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    await supabase.from("post_pillars").delete().eq("post_id", data.postId);
    if (data.pillarIds.length > 0) {
      const rows = data.pillarIds.map((pid) => ({
        post_id: data.postId,
        pillar_id: pid,
        workspace_id: data.workspaceId,
      }));
      const { error } = await supabase.from("post_pillars").insert(rows);
      if (error) throw new Error(error.message);
    }

    await supabase.from("post_tags").delete().eq("post_id", data.postId);
    const cleanTags = Array.from(
      new Set(data.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)),
    );
    if (cleanTags.length > 0) {
      const rows = cleanTags.map((tag) => ({
        post_id: data.postId,
        workspace_id: data.workspaceId,
        tag,
      }));
      const { error } = await supabase.from("post_tags").insert(rows);
      if (error) throw new Error(error.message);
    }
    return { ok: true as const };
  });
