import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useWorkspace } from "@/lib/workspace";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Copy, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { BrandTab } from "@/components/settings/brand-tab";
import { AISettingsTab } from "@/components/settings/ai-settings-tab";
import { AutomationTab } from "@/components/settings/automation-tab";

export const Route = createFileRoute("/app/settings")({
  head: () => ({ meta: [{ title: "Settings — OptimOwl KaHoots" }] }),
  component: SettingsPage,
});

type Role = "owner" | "admin" | "editor" | "approver";

interface MemberRow {
  user_id: string;
  role: Role;
  profiles: { display_name: string | null; email: string | null } | null;
}

interface InviteRow {
  id: string;
  email: string;
  role: Role;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

function SettingsPage() {
  const { current, refresh } = useWorkspace();
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("editor");
  const [busy, setBusy] = useState(false);

  const isAdmin = current?.role === "owner" || current?.role === "admin";

  const loadAll = async () => {
    if (!current) return;
    setName(current.name);
    const [{ data: m }, { data: inv }] = await Promise.all([
      supabase
        .from("workspace_members")
        .select("role, user_id, profiles:user_id(display_name, email)")
        .eq("workspace_id", current.id),
      supabase
        .from("workspace_invites")
        .select("id, email, role, token, expires_at, accepted_at, created_at")
        .eq("workspace_id", current.id)
        .order("created_at", { ascending: false }),
    ]);
    setMembers((m ?? []) as any);
    setInvites((inv ?? []) as any);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const save = async () => {
    if (!current) return;
    const { error } = await supabase.from("workspaces").update({ name }).eq("id", current.id);
    if (error) toast.error(error.message);
    else { toast.success("Workspace updated"); refresh(); }
  };

  const sendInvite = async () => {
    if (!current || !user) return;
    if (!inviteEmail.trim()) { toast.error("Enter an email."); return; }
    setBusy(true);
    const { data, error } = await supabase
      .from("workspace_invites")
      .insert({
        workspace_id: current.id,
        email: inviteEmail.trim().toLowerCase(),
        role: inviteRole,
        invited_by: user.id,
      })
      .select("token")
      .single();
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setInviteEmail("");
    const url = `${window.location.origin}/invite/${data!.token}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    toast.success("Invite created — link copied to clipboard");
    loadAll();
  };

  const revokeInvite = async (id: string) => {
    await supabase.from("workspace_invites").delete().eq("id", id);
    toast.success("Invite revoked");
    loadAll();
  };

  const copyLink = (token: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/invite/${token}`);
    toast.success("Invite link copied");
  };

  const removeMember = async (userId: string) => {
    if (!current) return;
    if (userId === current.owner_id) { toast.error("Can't remove the owner."); return; }
    await supabase.from("workspace_members").delete().eq("workspace_id", current.id).eq("user_id", userId);
    toast.success("Member removed");
    loadAll();
  };

  const updateRole = async (userId: string, role: Role) => {
    if (!current) return;
    const { error } = await supabase
      .from("workspace_members")
      .update({ role })
      .eq("workspace_id", current.id)
      .eq("user_id", userId);
    if (error) toast.error(error.message);
    else { toast.success("Role updated"); loadAll(); }
  };

  if (!current) return null;

  return (
    <div className="p-4 md:p-6">
      <h1 className="mb-6 text-lg font-semibold tracking-tight">Settings</h1>

      <Tabs defaultValue="workspace" className="w-full">
        <TabsList>
          <TabsTrigger value="workspace">Workspace</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="brand">Brand voice</TabsTrigger>
          <TabsTrigger value="automation">Automation</TabsTrigger>
          {isAdmin && <TabsTrigger value="ai">AI provider</TabsTrigger>}
        </TabsList>

        <TabsContent value="workspace" className="mt-6">
          <section className="max-w-md space-y-3">
            <Label>Workspace name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!isAdmin} />
            <Button onClick={save} disabled={!isAdmin}>Save</Button>
          </section>
        </TabsContent>

        <TabsContent value="members" className="mt-6">
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Members</h2>
            <div className="space-y-2">
              {members.map((m) => (
                <div key={m.user_id} className="flex items-center justify-between rounded-lg border border-border bg-card p-3 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{m.profiles?.display_name ?? "Member"}</div>
                    <div className="truncate text-xs text-muted-foreground">{m.profiles?.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAdmin && m.user_id !== current?.owner_id ? (
                      <Select value={m.role} onValueChange={(v) => updateRole(m.user_id, v as Role)}>
                        <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="editor">Editor</SelectItem>
                          <SelectItem value="approver">Approver</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="rounded-full bg-secondary px-2.5 py-1 text-xs capitalize">{m.role}</span>
                    )}
                    {isAdmin && m.user_id !== current?.owner_id && (
                      <Button variant="ghost" size="icon" onClick={() => removeMember(m.user_id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {isAdmin && (
            <section className="mt-10">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Invitations</h2>

              <div className="mb-4 flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-4">
                <div className="flex-1 min-w-[200px]">
                  <Label className="text-xs">Email</Label>
                  <Input
                    type="email"
                    placeholder="teammate@company.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </div>
                <div className="w-36">
                  <Label className="text-xs">Role</Label>
                  <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as Role)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="editor">Editor</SelectItem>
                      <SelectItem value="approver">Approver</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={sendInvite} disabled={busy}>
                  <UserPlus className="mr-1.5 h-4 w-4" /> Create invite
                </Button>
              </div>

              <div className="space-y-2">
                {invites.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                    No invitations yet.
                  </div>
                ) : invites.map((inv) => {
                  const expired = new Date(inv.expires_at) < new Date();
                  const status = inv.accepted_at ? "Accepted" : expired ? "Expired" : "Pending";
                  return (
                    <div key={inv.id} className="flex items-center justify-between rounded-lg border border-border bg-card p-3 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{inv.email}</div>
                        <div className="text-xs text-muted-foreground">
                          <span className="capitalize">{inv.role}</span> · {status} · {format(new Date(inv.created_at), "MMM d")}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {!inv.accepted_at && !expired && (
                          <Button variant="ghost" size="icon" onClick={() => copyLink(inv.token)} title="Copy invite link">
                            <Copy className="h-4 w-4" />
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" onClick={() => revokeInvite(inv.id)} title="Revoke">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                Tip: invite links are valid for 14 days. Recipients sign up or sign in, then accept the invite to join this workspace.
              </p>
            </section>
          )}
        </TabsContent>

        <TabsContent value="brand" className="mt-6">
          <BrandTab workspaceId={current.id} />
        </TabsContent>

        <TabsContent value="automation" className="mt-6">
          <AutomationTab workspaceId={current.id} />
        </TabsContent>

        {isAdmin && (
          <TabsContent value="ai" className="mt-6">
            <AISettingsTab workspaceId={current.id} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
