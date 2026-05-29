import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({ meta: [{ title: "Accept invitation — OptimOwl KaHoots" }] }),
  component: AcceptInvite,
});

function AcceptInvite() {
  const { token } = Route.useParams();
  const { user, loading } = useAuth();
  const { refresh, setCurrent } = useWorkspace();
  const nav = useNavigate();
  const [invite, setInvite] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("workspace_invites")
      .select("id, email, role, accepted_at, expires_at, workspace_id, workspaces:workspace_id(name)")
      .eq("token", token)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) setErr("This invite link is invalid.");
        else setInvite(data);
      });
  }, [token]);

  const accept = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("accept_workspace_invite", { _token: token });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Joined workspace");
    await refresh();
    // Switch to the joined workspace
    const { data: ws } = await supabase
      .from("workspaces")
      .select("id, name, slug, owner_id")
      .eq("id", data as string)
      .single();
    if (ws) setCurrent({ ...ws, role: invite.role } as any);
    nav({ to: "/app/composer" });
  };

  if (loading) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading…</div>;
  }

  if (err) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="max-w-sm rounded-xl border border-border bg-card p-6 text-center">
          <h1 className="mb-2 text-lg font-semibold">Invite unavailable</h1>
          <p className="text-sm text-muted-foreground">{err}</p>
        </div>
      </div>
    );
  }

  if (!invite) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading invite…</div>;
  }

  const expired = new Date(invite.expires_at) < new Date();

  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-elegant">
        <h1 className="text-lg font-semibold tracking-tight">Join {invite.workspaces?.name ?? "workspace"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          You've been invited as <span className="capitalize font-medium text-foreground">{invite.role}</span>.
        </p>

        {invite.accepted_at ? (
          <p className="mt-4 text-sm text-muted-foreground">This invite has already been accepted.</p>
        ) : expired ? (
          <p className="mt-4 text-sm text-destructive">This invite has expired.</p>
        ) : !user ? (
          <div className="mt-5 space-y-2">
            <p className="text-sm">Sign in or create an account to accept.</p>
            <Button className="w-full" onClick={() => nav({ to: "/auth", search: { redirect: `/invite/${token}` } as any })}>
              Sign in to accept
            </Button>
          </div>
        ) : (
          <Button className="mt-5 w-full" onClick={accept} disabled={busy}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Accept invitation
          </Button>
        )}
      </div>
    </div>
  );
}
