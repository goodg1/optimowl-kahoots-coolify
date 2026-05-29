import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function ensureAdmin(workspaceId: string, userId: string) {
  const { data } = await supabaseAdmin
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("Not a workspace member.");
  if (data.role !== "owner" && data.role !== "admin") throw new Error("Admin only.");
}

export const getOnboardingState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // members can read
    const { data: member } = await supabaseAdmin
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", data.workspaceId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!member) throw new Error("Not a workspace member.");

    const { data: settings } = await supabaseAdmin
      .from("workspace_settings")
      .select("onboarded_at, timezone, preferred_post_hour")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();

    const { count: pillarCount } = await supabaseAdmin
      .from("content_pillars")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", data.workspaceId);

    const { count: postCount } = await supabaseAdmin
      .from("posts")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", data.workspaceId);

    const { data: brand } = await supabaseAdmin
      .from("workspace_brand_profile")
      .select("niche, audience, voice_adjectives")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();

    return {
      onboardedAt: settings?.onboarded_at ?? null,
      timezone: settings?.timezone ?? "UTC",
      preferredHour: settings?.preferred_post_hour ?? 9,
      pillarCount: pillarCount ?? 0,
      postCount: postCount ?? 0,
      hasBrand: !!(brand?.niche || brand?.audience || (brand?.voice_adjectives?.length ?? 0) > 0),
      role: member.role as "owner" | "admin" | "editor" | "approver",
    };
  });

export const completeOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      timezone: z.string().min(1).max(80).optional(),
      preferredHour: z.number().int().min(0).max(23).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(data.workspaceId, context.userId);
    const payload: any = {
      workspace_id: data.workspaceId,
      onboarded_at: new Date().toISOString(),
    };
    if (data.timezone) payload.timezone = data.timezone;
    if (typeof data.preferredHour === "number") payload.preferred_post_hour = data.preferredHour;
    const { error } = await supabaseAdmin
      .from("workspace_settings")
      .upsert(payload, { onConflict: "workspace_id" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const skipOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(data.workspaceId, context.userId);
    const { error } = await supabaseAdmin
      .from("workspace_settings")
      .upsert(
        { workspace_id: data.workspaceId, onboarded_at: new Date().toISOString() },
        { onConflict: "workspace_id" },
      );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
