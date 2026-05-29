import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { processTarget, type DueTargetRow } from "@/server/publishers/index.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-cron-secret, apikey",
};

export const Route = createFileRoute("/api/public/publish-due")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        // Auth: shared secret header. Required in production.
        const expected = process.env.CRON_SHARED_SECRET;
        if (expected) {
          const provided = request.headers.get("x-cron-secret");
          if (provided !== expected) {
            return new Response(JSON.stringify({ error: "unauthorized" }), {
              status: 401,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }
        }

        const nowIso = new Date().toISOString();

        // Step 1: flip due posts (scheduled & past due, approved or no approval needed) → publishing
        // Posts that still need approval are skipped.
        const { data: duePosts } = await supabaseAdmin
          .from("posts")
          .select("id, status, requires_approval, scheduled_at")
          .lte("scheduled_at", nowIso)
          .in("status", ["scheduled"])
          .limit(100);

        const dueIds = (duePosts ?? []).map((p) => p.id);
        if (dueIds.length) {
          await supabaseAdmin
            .from("posts")
            .update({ status: "publishing" })
            .in("id", dueIds);
        }

        // Step 2: collect all targets in pending state for those (or already-publishing) posts
        const { data: targets } = await supabaseAdmin
          .from("post_targets")
          .select("id, post_id, workspace_id, platform, caption, attempts")
          .eq("status", "pending")
          .in(
            "post_id",
            // include any post in publishing state, regardless of when picked up
            (
              await supabaseAdmin
                .from("posts")
                .select("id")
                .in("status", ["publishing"])
                .limit(200)
            ).data?.map((p) => p.id) ?? [],
          )
          .limit(200);

        const results: { id: string; status: string }[] = [];
        for (const t of (targets ?? []) as DueTargetRow[]) {
          results.push(await processTarget(t));
        }

        // Step 3: roll up post-level status
        const touchedPostIds = Array.from(
          new Set((targets ?? []).map((t) => t.post_id)),
        );
        for (const pid of touchedPostIds) {
          const { data: rem } = await supabaseAdmin
            .from("post_targets")
            .select("status")
            .eq("post_id", pid);
          const statuses = (rem ?? []).map((r) => r.status);
          if (statuses.length === 0) continue;
          let newStatus:
            | "published"
            | "failed"
            | "needs_manual"
            | "publishing"
            | null = null;
          if (statuses.every((s) => s === "published")) newStatus = "published";
          else if (statuses.every((s) => s === "failed")) newStatus = "failed";
          else if (statuses.every((s) => s === "needs_manual" || s === "published"))
            newStatus = "needs_manual";
          else if (statuses.some((s) => s === "pending")) newStatus = "publishing";
          if (newStatus) {
            await supabaseAdmin.from("posts").update({ status: newStatus }).eq("id", pid);
          }
        }

        return new Response(
          JSON.stringify({ ok: true, processed: results.length, results }),
          { status: 200, headers: { "Content-Type": "application/json", ...CORS } },
        );
      },
    },
  },
});
