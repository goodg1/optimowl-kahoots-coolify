import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { PLATFORMS, type Platform } from "@/lib/platforms";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plug, PlugZap, AlertCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import {
  getProvidersStatus,
  startOAuthConnect,
  disconnectAccount,
} from "@/server/oauth/oauth.functions";
import { providerForPlatform, type OAuthProviderId } from "@/server/oauth/providers";

export const Route = createFileRoute("/app/accounts")({
  head: () => ({ meta: [{ title: "Connected accounts — OptimOwl KaHoots" }] }),
  component: AccountsPage,
});

interface Account {
  id: string;
  platform: Platform;
  display_name: string;
  handle: string | null;
  avatar_url: string | null;
  api_configured: boolean;
  connected_at: string | null;
  scopes: string[] | null;
}

function AccountsPage() {
  const { current } = useWorkspace();
  const [rows, setRows] = useState<Account[]>([]);
  const [busy, setBusy] = useState<Platform | null>(null);
  const [providersStatus, setProvidersStatus] = useState<Record<OAuthProviderId, boolean> | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const startFn = useServerFn(startOAuthConnect);
  const disconnectFn = useServerFn(disconnectAccount);
  const statusFn = useServerFn(getProvidersStatus);

  const load = async () => {
    if (!current) return;
    const { data } = await supabase
      .from("social_accounts")
      .select("id, platform, display_name, handle, avatar_url, api_configured, connected_at, scopes")
      .eq("workspace_id", current.id);
    setRows((data ?? []) as Account[]);
  };

  useEffect(() => { load(); }, [current?.id]);

  useEffect(() => {
    statusFn({}).then(setProvidersStatus).catch(() => setProvidersStatus({ linkedin: false, x: false }));
  }, []);

  // Read OAuth result from URL on mount, then strip the query.
  useEffect(() => {
    const url = new URL(window.location.href);
    const oauth = url.searchParams.get("oauth");
    if (!oauth) return;
    const message = url.searchParams.get("message") ?? "";
    if (oauth === "ok") setBanner({ kind: "ok", text: message || "Account connected." });
    else setBanner({ kind: "error", text: message || "Could not connect account." });
    url.searchParams.delete("oauth");
    url.searchParams.delete("message");
    url.searchParams.delete("provider");
    window.history.replaceState({}, "", url.pathname + (url.search ? `?${url.searchParams}` : ""));
  }, []);

  const handleConnect = async (platform: Platform) => {
    if (!current) return;
    const provider = providerForPlatform(platform);
    if (!provider) {
      toast.error(`No OAuth flow available for ${platform} yet.`);
      return;
    }
    setBusy(platform);
    try {
      const r = await startFn({ data: { provider: provider.id, workspaceId: current.id } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      window.location.href = r.authorizeUrl;
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to start OAuth flow.");
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async (platform: Platform) => {
    if (!current) return;
    const provider = providerForPlatform(platform);
    if (!provider) return;
    setBusy(platform);
    const r = await disconnectFn({ data: { provider: provider.id, workspaceId: current.id } });
    setBusy(null);
    if (!r.ok) toast.error(r.error);
    else { toast.success("Disconnected"); load(); }
  };

  const handleManualToggle = async (a: Account) => {
    // For platforms without an OAuth flow yet (Meta, TikTok, Threads), keep the
    // existing demo toggle so users can preview the publish pipeline.
    const { error } = await supabase
      .from("social_accounts")
      .update({ api_configured: !a.api_configured })
      .eq("id", a.id);
    if (error) { toast.error(error.message); return; }
    toast.success(a.api_configured ? "Marked as not configured" : "Marked as configured (demo)");
    load();
  };

  return (
    <div className="p-4 md:p-6">
      <h1 className="mb-1 text-lg font-semibold tracking-tight">Connected accounts</h1>
      <p className="mb-6 max-w-2xl text-xs text-muted-foreground">
        Connect each platform once. OptimOwl KaHoots will publish on your behalf at the scheduled time.
        Platforms without a real connection still get drafts and schedules — they're flagged{" "}
        <em>Needs manual post</em> in the queue.
      </p>

      {banner && (
        <div
          className={`mb-4 flex items-start gap-2 rounded-lg border p-3 text-sm ${
            banner.kind === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-destructive/30 bg-destructive/10 text-destructive-foreground"
          }`}
        >
          {banner.kind === "ok" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 flex-none" />
          )}
          <span className="break-words">{banner.text}</span>
          <button
            className="ml-auto text-xs opacity-70 hover:opacity-100"
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((a) => {
          const oauthProvider = providerForPlatform(a.platform);
          const credsConfigured = oauthProvider ? !!providersStatus?.[oauthProvider.id] : false;
          const isOAuth = !!oauthProvider;
          const isConnected = !!a.api_configured;
          const isBusy = busy === a.platform;

          return (
            <div
              key={a.id}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="flex items-center gap-3">
                <span
                  className="grid h-9 w-9 place-items-center rounded-full text-sm font-bold text-white"
                  style={{ background: PLATFORMS[a.platform].colorVar }}
                >
                  {PLATFORMS[a.platform].shortLabel}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{PLATFORMS[a.platform].name}</span>
                    {isConnected && (
                      <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                        Connected
                      </Badge>
                    )}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {a.handle ?? a.display_name}
                  </div>
                </div>
              </div>

              {isOAuth ? (
                <div className="flex items-center justify-between">
                  <div className="text-xs text-muted-foreground">
                    {!credsConfigured
                      ? "Server credentials missing"
                      : isConnected
                        ? a.connected_at
                          ? `Connected ${new Date(a.connected_at).toLocaleDateString()}`
                          : "Connected"
                        : "Not connected"}
                  </div>
                  {isConnected ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleDisconnect(a.platform)}
                    >
                      {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Disconnect"}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={isBusy || !credsConfigured}
                      onClick={() => handleConnect(a.platform)}
                      title={
                        !credsConfigured
                          ? `Add ${oauthProvider!.clientIdEnv} and ${oauthProvider!.clientSecretEnv} as backend secrets first.`
                          : undefined
                      }
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : credsConfigured ? (
                        <PlugZap className="h-3.5 w-3.5" />
                      ) : (
                        <Plug className="h-3.5 w-3.5" />
                      )}
                      <span className="ml-1.5">Connect</span>
                    </Button>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {a.api_configured ? "Auto (demo)" : "Manual"}
                  </span>
                  <Switch checked={a.api_configured} onCheckedChange={() => handleManualToggle(a)} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-6 space-y-2 rounded-md bg-muted/50 p-4 text-xs text-muted-foreground">
        <p>
          <strong>LinkedIn & X</strong> use real OAuth. The "Connect" button stays disabled until backend
          credentials are added. Meta, TikTok, and Threads still use the demo toggle for now.
        </p>
        <p>
          <strong>Setup checklist for an admin:</strong> create a developer app on each provider, add{" "}
          <code className="rounded bg-background/60 px-1">/api/public/oauth/&lt;provider&gt;/callback</code>{" "}
          on this domain as the redirect URI, then add the client ID and secret as backend secrets
          (<code className="rounded bg-background/60 px-1">LINKEDIN_CLIENT_ID</code>,{" "}
          <code className="rounded bg-background/60 px-1">LINKEDIN_CLIENT_SECRET</code>,{" "}
          <code className="rounded bg-background/60 px-1">X_CLIENT_ID</code>,{" "}
          <code className="rounded bg-background/60 px-1">X_CLIENT_SECRET</code>).
        </p>
      </div>
    </div>
  );
}
