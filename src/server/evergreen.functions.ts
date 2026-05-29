import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";


const PLATFORM_VALUES = ["x", "linkedin", "instagram", "facebook", "tiktok", "threads"] as const;

const ItemSchema = z.object({
  id: z.string().uuid().optional(),
  workspaceId: z.string().uuid(),
  pillarId: z.string().uuid().nullable().optional(),
  caption: z.string().min(1).max(8000),
  hashtags: z.string().max(800).nullable().optional(),
  imageBrief: z.string().max(500).nullable().optional(),
  platforms: z.array(z.enum(PLATFORM_VALUES)).min(1).max(6),
  cooldownDays: z.number().int().min(1).max(365).default(60),
  status: z.enum(["active", "retired"]).default("active"),
  sourcePostId: z.string().uuid().nullable().optional(),
});

export const upsertEvergreenItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ItemSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const row = {
      workspace_id: data.workspaceId,
      created_by: userId,
      pillar_id: data.pillarId ?? null,
      caption: data.caption,
      hashtags: data.hashtags ?? null,
      image_brief: data.imageBrief ?? null,
      platforms: data.platforms as any,
      cooldown_days: data.cooldownDays,
      status: data.status,
      source_post_id: data.sourcePostId ?? null,
    };
    if (data.id) {
      const { error } = await supabase.from("evergreen_items").update(row).eq("id", data.id);
      if (error) return { ok: false as const, error: error.message };
      return { ok: true as const, id: data.id };
    }
    const { data: ins, error } = await supabase
      .from("evergreen_items")
      .insert(row)
      .select("id")
      .single();
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, id: ins!.id };
  });

export const deleteEvergreenItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("evergreen_items").delete().eq("id", data.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

// Save an existing post into the evergreen library
export const saveFromPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      postId: z.string().uuid(),
      cooldownDays: z.number().int().min(1).max(365).default(60),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: post } = await supabase
      .from("posts")
      .select("id, base_caption, post_targets(platform), post_pillars(pillar_id)")
      .eq("id", data.postId)
      .maybeSingle();
    if (!post) return { ok: false as const, error: "Post not found" };

    const platforms = (post.post_targets ?? []).map((t: any) => t.platform);
    if (!platforms.length) return { ok: false as const, error: "Post has no platforms" };
    const pillarId = (post.post_pillars ?? [])[0]?.pillar_id ?? null;

    const { error } = await supabase.from("evergreen_items").insert({
      workspace_id: data.workspaceId,
      created_by: userId,
      source_post_id: data.postId,
      pillar_id: pillarId,
      caption: post.base_caption ?? "",
      platforms: platforms as any,
      cooldown_days: data.cooldownDays,
    });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

// ---------------------------------------------------------------------------
// Autofill — picks eligible evergreen items and schedules them where the
// calendar is sparse over the next 7 days.
// ---------------------------------------------------------------------------
// Autofill — server-only logic in ./evergreen/autofill.server
// ---------------------------------------------------------------------------

export const autofillNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { autofillWorkspace } = await import("./evergreen/autofill.server");
    const created = await autofillWorkspace(data.workspaceId);
    return { ok: true as const, created };
  });

// Workspace settings CRUD
const SettingsSchema = z.object({
  workspaceId: z.string().uuid(),
  evergreenAutofill: z.boolean(),
  evergreenMinPerWeek: z.number().int().min(0).max(21),
  preferredPostHour: z.number().int().min(0).max(23),
  timezone: z.string().max(60).default("UTC"),
});

export const upsertWorkspaceSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SettingsSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("workspace_settings").upsert({
      workspace_id: data.workspaceId,
      evergreen_autofill: data.evergreenAutofill,
      evergreen_min_per_week: data.evergreenMinPerWeek,
      preferred_post_hour: data.preferredPostHour,
      timezone: data.timezone,
    });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });
