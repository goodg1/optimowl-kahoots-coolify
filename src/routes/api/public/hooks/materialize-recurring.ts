import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { materializeWorkspace } from "@/server/recurring/materialize.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-cron-secret, apikey",
};

// Daily cron — rolls all active templates 14 days forward.
// Idempotent: re-running the same day skips already-created occurrences.
export const Route = createFileRoute("/api/public/hooks/materialize-recurring")({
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
          .from("workspaces")
          .select("id")
          .limit(1000);

        let total = 0;
        const results: Array<{ workspaceId: string; created: number; error?: string }> = [];
        for (const w of workspaces ?? []) {
          try {
            const created = await materializeWorkspace(w.id);
            total += created;
            if (created > 0) results.push({ workspaceId: w.id, created });
          } catch (e: any) {
            results.push({ workspaceId: w.id, created: 0, error: String(e?.message ?? e) });
          }
        }

        return Response.json({ ok: true, totalCreated: total, results });
      },
    },
  },
});
