import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Schema = z.object({
  workspaceId: z.string().uuid(),
  days: z.number().int().min(1).max(365).default(30),
  limit: z.number().int().min(50).max(800).default(400),
});

export interface GraphPillar {
  id: string;
  name: string;
  color: string;
  description: string | null;
}
export interface GraphPost {
  id: string;
  caption: string;
  status: string;
  scheduled_at: string | null;
  created_at: string;
  platforms: string[];
}
export interface GraphTag {
  tag: string;
  count: number;
}
export interface GraphEdge {
  source: string;
  target: string;
  kind: "pillar-post" | "post-tag";
}

export const loadGraphData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Schema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const since = new Date(Date.now() - data.days * 24 * 60 * 60 * 1000).toISOString();

    const [pillarsRes, postsRes] = await Promise.all([
      supabase
        .from("content_pillars")
        .select("id, name, color, description")
        .eq("workspace_id", data.workspaceId)
        .order("position"),
      supabase
        .from("posts")
        .select("id, base_caption, status, scheduled_at, created_at")
        .eq("workspace_id", data.workspaceId)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(data.limit),
    ]);
    if (pillarsRes.error) throw new Error(pillarsRes.error.message);
    if (postsRes.error) throw new Error(postsRes.error.message);

    const postIds = (postsRes.data ?? []).map((p) => p.id);

    const [pillarLinksRes, tagsRes, targetsRes] = await Promise.all([
      postIds.length
        ? supabase.from("post_pillars").select("post_id, pillar_id").in("post_id", postIds)
        : Promise.resolve({ data: [] as { post_id: string; pillar_id: string }[], error: null }),
      postIds.length
        ? supabase.from("post_tags").select("post_id, tag").in("post_id", postIds)
        : Promise.resolve({ data: [] as { post_id: string; tag: string }[], error: null }),
      postIds.length
        ? supabase.from("post_targets").select("post_id, platform").in("post_id", postIds)
        : Promise.resolve({ data: [] as { post_id: string; platform: string }[], error: null }),
    ]);
    if ((pillarLinksRes as any).error) throw new Error((pillarLinksRes as any).error.message);
    if ((tagsRes as any).error) throw new Error((tagsRes as any).error.message);

    const platformsByPost = new Map<string, string[]>();
    for (const t of (targetsRes.data ?? []) as { post_id: string; platform: string }[]) {
      const arr = platformsByPost.get(t.post_id) ?? [];
      if (!arr.includes(t.platform)) arr.push(t.platform);
      platformsByPost.set(t.post_id, arr);
    }

    const pillars: GraphPillar[] = pillarsRes.data ?? [];
    const posts: GraphPost[] = (postsRes.data ?? []).map((p) => ({
      id: p.id,
      caption: (p.base_caption ?? "").slice(0, 140),
      status: p.status,
      scheduled_at: p.scheduled_at,
      created_at: p.created_at,
      platforms: platformsByPost.get(p.id) ?? [],
    }));

    const tagCounts = new Map<string, number>();
    for (const t of (tagsRes.data ?? []) as { post_id: string; tag: string }[]) {
      tagCounts.set(t.tag, (tagCounts.get(t.tag) ?? 0) + 1);
    }
    const tags: GraphTag[] = Array.from(tagCounts.entries()).map(([tag, count]) => ({ tag, count }));

    const edges: GraphEdge[] = [
      ...((pillarLinksRes.data ?? []) as { post_id: string; pillar_id: string }[]).map((l) => ({
        source: `pillar:${l.pillar_id}`,
        target: `post:${l.post_id}`,
        kind: "pillar-post" as const,
      })),
      ...((tagsRes.data ?? []) as { post_id: string; tag: string }[]).map((l) => ({
        source: `post:${l.post_id}`,
        target: `tag:${l.tag}`,
        kind: "post-tag" as const,
      })),
    ];

    return { pillars, posts, tags, edges };
  });

export const pillarMix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ workspaceId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("pillar_mix_last_30d", {
      _workspace: data.workspaceId,
    });
    if (error) throw new Error(error.message);
    return { rows: rows ?? [] };
  });
