import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const WorkspaceSchema = z.object({
  workspaceId: z.string().uuid(),
  days: z.number().int().min(1).max(365).default(30),
});

export interface OverviewStats {
  drafts: number;
  scheduled: number;
  published: number;
  needsManual: number;
  failed: number;
  totalImpressions: number;
  totalEngagements: number;
  avgEngagementRate: number; // 0..1
  publishedInWindow: number;
}

export const loadAnalyticsOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => WorkspaceSchema.parse(d))
  .handler(async ({ data, context }): Promise<OverviewStats> => {
    const { supabase } = context;
    const since = new Date(
      Date.now() - data.days * 24 * 60 * 60 * 1000,
    ).toISOString();

    const statuses = ["draft", "scheduled", "published", "needs_manual", "failed"] as const;
    const counts = await Promise.all(
      statuses.map((s) =>
        supabase
          .from("posts")
          .select("id", { count: "exact", head: true })
          .eq("workspace_id", data.workspaceId)
          .eq("status", s),
      ),
    );

    const { count: publishedInWindow } = await supabase
      .from("posts")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", data.workspaceId)
      .eq("status", "published")
      .gte("scheduled_at", since);

    const { data: metrics } = await supabase
      .from("post_metrics_latest" as any)
      .select("impressions, likes, comments, shares, engagement_rate, captured_at")
      .eq("workspace_id", data.workspaceId)
      .gte("captured_at", since);

    let totalImpressions = 0;
    let totalEngagements = 0;
    let erSum = 0;
    let erCount = 0;
    for (const m of (metrics ?? []) as any[]) {
      totalImpressions += m.impressions ?? 0;
      totalEngagements += (m.likes ?? 0) + (m.comments ?? 0) + (m.shares ?? 0);
      if (typeof m.engagement_rate === "number" || typeof m.engagement_rate === "string") {
        erSum += Number(m.engagement_rate);
        erCount += 1;
      }
    }

    return {
      drafts: counts[0].count ?? 0,
      scheduled: counts[1].count ?? 0,
      published: counts[2].count ?? 0,
      needsManual: counts[3].count ?? 0,
      failed: counts[4].count ?? 0,
      publishedInWindow: publishedInWindow ?? 0,
      totalImpressions,
      totalEngagements,
      avgEngagementRate: erCount > 0 ? erSum / erCount : 0,
    };
  });

export const loadPillarPerformance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => WorkspaceSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc(
      "pillar_performance" as any,
      { _workspace: data.workspaceId, _days: data.days },
    );
    if (error) throw new Error(error.message);
    return { rows: (rows ?? []) as Array<{
      pillar_id: string;
      name: string;
      color: string;
      post_count: number;
      avg_engagement_rate: number;
      total_impressions: number;
      total_engagements: number;
    }> };
  });

export const loadBestPostingTimes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      days: z.number().int().min(1).max(365).default(90),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc(
      "best_posting_times" as any,
      { _workspace: data.workspaceId, _days: data.days },
    );
    if (error) throw new Error(error.message);
    return { rows: (rows ?? []) as Array<{
      weekday: number;
      hour: number;
      post_count: number;
      avg_engagement_rate: number;
    }> };
  });

export const loadTopPosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      days: z.number().int().min(1).max(365).default(30),
      limit: z.number().int().min(1).max(50).default(10),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc(
      "top_posts" as any,
      { _workspace: data.workspaceId, _days: data.days, _limit: data.limit },
    );
    if (error) throw new Error(error.message);
    return { rows: (rows ?? []) as Array<{
      post_id: string;
      caption: string;
      scheduled_at: string;
      total_impressions: number;
      total_engagements: number;
      avg_engagement_rate: number;
      is_evergreen: boolean;
    }> };
  });

export const loadEvergreenSuggestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ workspaceId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const [retire, promote] = await Promise.all([
      context.supabase.rpc("evergreen_retire_candidates" as any, {
        _workspace: data.workspaceId,
        _threshold: 0.005,
      }),
      context.supabase.rpc("evergreen_promote_candidates" as any, {
        _workspace: data.workspaceId,
        _days: 90,
      }),
    ]);
    if (retire.error) throw new Error(retire.error.message);
    if (promote.error) throw new Error(promote.error.message);
    return {
      retire: (retire.data ?? []) as Array<{
        item_id: string;
        caption: string;
        use_count: number;
        avg_engagement_rate: number;
      }>,
      promote: (promote.data ?? []) as Array<{
        post_id: string;
        caption: string;
        avg_engagement_rate: number;
        total_impressions: number;
      }>,
    };
  });

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export const retireEvergreenItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ itemId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("evergreen_items")
      .update({ status: "retired" })
      .eq("id", data.itemId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

export const promotePostToEvergreen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      postId: z.string().uuid(),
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
      cooldown_days: 60,
    });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

// ---------------------------------------------------------------------------
// Demo seeding — generates realistic-looking metrics for already-published
// posts. Used so the analytics dashboard isn't empty before any platform API
// is wired in. Idempotent: replaces the latest snapshot for each target.
// ---------------------------------------------------------------------------
export const seedDemoMetrics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ workspaceId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: targets } = await supabase
      .from("post_targets")
      .select("id, post_id, workspace_id, platform, post:posts!inner(status, scheduled_at)")
      .eq("workspace_id", data.workspaceId)
      .limit(500);

    const rows: Array<Record<string, unknown>> = [];
    for (const t of (targets ?? []) as any[]) {
      if (t.post?.status !== "published") continue;
      const impressions = Math.floor(200 + Math.random() * 4800);
      const likes = Math.floor(impressions * (0.005 + Math.random() * 0.05));
      const comments = Math.floor(likes * (0.05 + Math.random() * 0.2));
      const shares = Math.floor(likes * (0.03 + Math.random() * 0.15));
      const clicks = Math.floor(impressions * (0.005 + Math.random() * 0.03));
      const follows = Math.floor(impressions * (0.0005 + Math.random() * 0.005));
      const engagement_rate = impressions > 0
        ? Math.min(0.5, (likes + comments + shares) / impressions)
        : 0;
      rows.push({
        workspace_id: t.workspace_id,
        post_id: t.post_id,
        target_id: t.id,
        platform: t.platform,
        impressions,
        likes,
        comments,
        shares,
        clicks,
        follows,
        engagement_rate: engagement_rate.toFixed(4),
        captured_at: new Date().toISOString(),
      });
    }

    if (rows.length === 0) {
      return { ok: true as const, inserted: 0 };
    }

    // Note: post_metrics has no client INSERT policy, so this requires the
    // service-role admin client on the server.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("post_metrics").insert(rows as any);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, inserted: rows.length };
  });
