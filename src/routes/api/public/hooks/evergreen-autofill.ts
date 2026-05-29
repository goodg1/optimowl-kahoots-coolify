import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { autofillWorkspace } from "@/server/evergreen/autofill.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-cron-secret, apikey",
};

// Daily cron — for each workspace that opted in, top up sparse weeks
// from the evergreen library. No-op for workspaces without the toggle.
export const Route = createFileRoute("/api/public/hooks/evergreen-autofill")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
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

        const { data: workspaces } = await supabaseAdmin
          .from("workspace_settings")
          .select("workspace_id")
          .eq("evergreen_autofill", true)
          .limit(1000);

        let total = 0;
        const results: Array<{ workspaceId: string; created: number; error?: string }> = [];
        for (const w of workspaces ?? []) {
          try {
            const created = await autofillWorkspace(w.workspace_id);
            total += created;
            if (created > 0) results.push({ workspaceId: w.workspace_id, created });
          } catch (e: any) {
            results.push({ workspaceId: w.workspace_id, created: 0, error: String(e?.message ?? e) });
          }
        }

        return Response.json({ ok: true, totalCreated: total, results });
      },
    },
  },
});
