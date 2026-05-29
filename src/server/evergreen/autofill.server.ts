import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function autofillWorkspace(workspaceId: string): Promise<number> {
  const { data: settings } = await supabaseAdmin
    .from("workspace_settings")
    .select("evergreen_autofill, evergreen_min_per_week, preferred_post_hour")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (!settings?.evergreen_autofill) return 0;

  const minPerWeek = settings.evergreen_min_per_week ?? 3;
  const hour = settings.preferred_post_hour ?? 9;

  const now = new Date();
  const horizon = new Date(now.getTime() + 7 * 86400000);

  const { data: scheduled } = await supabaseAdmin
    .from("post_targets")
    .select("platform, post:post_id(scheduled_at, workspace_id)")
    .eq("workspace_id", workspaceId)
    .gte("post.scheduled_at", now.toISOString())
    .lte("post.scheduled_at", horizon.toISOString());

  const perPlatform: Record<string, number> = {};
  for (const t of scheduled ?? []) {
    if ((t as any).post?.workspace_id !== workspaceId) continue;
    perPlatform[t.platform] = (perPlatform[t.platform] ?? 0) + 1;
  }

  const cooldownThreshold = (item: any): boolean => {
    if (!item.last_used_at) return true;
    const elapsed = (Date.now() - new Date(item.last_used_at).getTime()) / 86400000;
    return elapsed >= (item.cooldown_days ?? 60);
  };

  const { data: pool } = await supabaseAdmin
    .from("evergreen_items")
    .select("id, caption, hashtags, platforms, cooldown_days, last_used_at, use_count, pillar_id, created_by, source_post_id")
    .eq("workspace_id", workspaceId)
    .eq("status", "active");

  if (!pool?.length) return 0;

  // Performance signal: pull latest engagement rate for each item's source post.
  // Items above the median get a small boost; items below get pushed down.
  const sourceIds = pool.map((p) => p.source_post_id).filter((x): x is string => !!x);
  const erByPost = new Map<string, number>();
  if (sourceIds.length) {
    const { data: metrics } = await supabaseAdmin
      .from("post_metrics_latest" as any)
      .select("post_id, engagement_rate")
      .in("post_id", sourceIds);
    for (const m of (metrics ?? []) as any[]) {
      erByPost.set(m.post_id, Number(m.engagement_rate) || 0);
    }
  }
  const ers = Array.from(erByPost.values()).sort((a, b) => a - b);
  const median = ers.length ? ers[Math.floor(ers.length / 2)] : 0;
  const scoreOf = (item: any): number => {
    const er = item.source_post_id ? erByPost.get(item.source_post_id) ?? null : null;
    // Lower score wins (we sort ascending). Base = use_count, so least-used first.
    // Add small adjustments: under-performers +2, no-data +0, over-performers -1.
    const useBase = item.use_count ?? 0;
    if (er === null) return useBase;
    if (median > 0 && er < median * 0.5) return useBase + 2;
    if (median > 0 && er > median * 1.2) return useBase - 1;
    return useBase;
  };
  const eligible = pool.filter(cooldownThreshold).sort((a, b) => scoreOf(a) - scoreOf(b));
  if (!eligible.length) return 0;

  let created = 0;
  let dayOffset = 1;
  const used = new Set<string>();

  for (const platform of ["x", "linkedin", "instagram", "facebook", "tiktok", "threads"] as const) {
    const have = perPlatform[platform] ?? 0;
    const need = Math.max(0, minPerWeek - have);
    for (let i = 0; i < need; i++) {
      const item = eligible.find((it) => (it.platforms ?? []).includes(platform) && !used.has(it.id));
      if (!item) break;
      used.add(item.id);

      const when = new Date(now);
      when.setUTCDate(when.getUTCDate() + dayOffset);
      when.setUTCHours(hour, 0, 0, 0);
      dayOffset = (dayOffset % 6) + 1;

      const fullCaption = item.hashtags ? `${item.caption}\n\n${item.hashtags}` : item.caption;

      const { data: post, error: postErr } = await supabaseAdmin
        .from("posts")
        .insert({
          workspace_id: workspaceId,
          author_id: item.created_by,
          base_caption: fullCaption,
          status: "scheduled",
          scheduled_at: when.toISOString(),
          source_evergreen_id: item.id,
        })
        .select("id")
        .single();
      if (postErr || !post) continue;

      await supabaseAdmin.from("post_targets").insert({
        post_id: post.id,
        workspace_id: workspaceId,
        platform,
        caption: fullCaption,
      });

      if (item.pillar_id) {
        await supabaseAdmin.from("post_pillars").insert({
          post_id: post.id,
          workspace_id: workspaceId,
          pillar_id: item.pillar_id,
        });
      }

      await supabaseAdmin
        .from("evergreen_items")
        .update({ last_used_at: new Date().toISOString(), use_count: (item.use_count ?? 0) + 1 })
        .eq("id", item.id);

      created++;
    }
  }

  return created;
}
