import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseRRule, expandRule } from "./recurring/rrule";

const PLATFORM_VALUES = ["x", "linkedin", "instagram", "facebook", "tiktok", "threads"] as const;

const TemplateSchema = z.object({
  id: z.string().uuid().optional(),
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(120),
  pillarId: z.string().uuid().nullable().optional(),
  platforms: z.array(z.enum(PLATFORM_VALUES)).min(1).max(6),
  rrule: z.string().min(5).max(200),
  timezone: z.string().max(60).default("UTC"),
  prompt: z.string().min(3).max(1000),
  tone: z.string().max(40).nullable().optional(),
  includeCta: z.boolean().default(false),
  includeImageBrief: z.boolean().default(false),
  status: z.enum(["active", "paused"]).default("active"),
});

export const upsertRecurringTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => TemplateSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const row = {
      workspace_id: data.workspaceId,
      created_by: userId,
      name: data.name,
      pillar_id: data.pillarId ?? null,
      platforms: data.platforms as any,
      rrule: data.rrule,
      timezone: data.timezone,
      prompt: data.prompt,
      tone: data.tone ?? null,
      include_cta: data.includeCta,
      include_image_brief: data.includeImageBrief,
      status: data.status,
    };
    if (data.id) {
      const { error } = await supabase.from("recurring_templates").update(row).eq("id", data.id);
      if (error) return { ok: false as const, error: error.message };
      return { ok: true as const, id: data.id };
    }
    const { data: ins, error } = await supabase
      .from("recurring_templates")
      .insert(row)
      .select("id")
      .single();
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, id: ins!.id };
  });

export const deleteRecurringTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("recurring_templates").delete().eq("id", data.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

export const previewRRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ rrule: z.string().min(5).max(200), count: z.number().int().min(1).max(20).default(5) }).parse(d),
  )
  .handler(async ({ data }) => {
    try {
      const rule = parseRRule(data.rrule);
      const from = new Date();
      const to = new Date(Date.now() + 90 * 86400000);
      const dates = expandRule(rule, from, to, data.count);
      return { ok: true as const, dates };
    } catch (e: any) {
      return { ok: false as const, error: e?.message ?? "Invalid rule" };
    }
  });

// ---------------------------------------------------------------------------
// Materializer — server-only logic lives in ./recurring/materialize.server
// ---------------------------------------------------------------------------

export const materializeNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { materializeWorkspace } = await import("./recurring/materialize.server");
    const created = await materializeWorkspace(data.workspaceId);
    return { ok: true as const, created };
  });
