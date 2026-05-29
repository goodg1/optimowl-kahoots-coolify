// Server functions exposed to the client for OAuth account management.
// The OAuth callback lives at /api/public/oauth/$provider/callback because
// the provider redirects there with no Lovable session — auth there is
// proven by the opaque `state` token we issue in `startOAuthConnect`.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const ProviderSchema = z.object({ provider: z.enum(["linkedin", "x"]) });
const StartSchema = z.object({
  provider: z.enum(["linkedin", "x"]),
  workspaceId: z.string().uuid(),
});
const DisconnectSchema = z.object({
  workspaceId: z.string().uuid(),
  provider: z.enum(["linkedin", "x"]),
});

/**
 * Returns which providers have credentials configured on the server (env vars set).
 * Used by the UI to decide whether to show "Connect" or "Configure credentials first".
 */
export const getProvidersStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { isProviderConfigured } = await import("./oauth.server");
  return {
    linkedin: isProviderConfigured("linkedin"),
    x: isProviderConfigured("x"),
  };
});

/**
 * Begins an OAuth connect flow. Validates that the caller is a workspace admin,
 * generates state + PKCE, persists them, and returns the provider authorize URL.
 * The client then sets window.location.href to that URL.
 */
export const startOAuthConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => StartSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Verify the caller can manage accounts in this workspace (owner/admin).
    const { data: roleRow, error: roleErr } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", data.workspaceId)
      .eq("user_id", userId)
      .maybeSingle();
    if (roleErr) return { ok: false as const, error: roleErr.message };
    if (!roleRow || !["owner", "admin"].includes(roleRow.role)) {
      return { ok: false as const, error: "Only workspace owners or admins can connect accounts." };
    }

    const { OAUTH_PROVIDERS } = await import("./providers");
    const {
      getProviderCredentials,
      generatePkcePair,
      generateState,
      buildAuthorizeUrl,
      buildRedirectUri,
    } = await import("./oauth.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const provider = OAUTH_PROVIDERS[data.provider];
    const creds = getProviderCredentials(provider);
    if (!creds) {
      return {
        ok: false as const,
        error: `${provider.label} OAuth credentials are not configured. Add ${provider.clientIdEnv} and ${provider.clientSecretEnv} to backend secrets first.`,
      };
    }

    const { getRequest } = await import("@tanstack/react-start/server");
    const request = getRequest();
    if (!request) return { ok: false as const, error: "No request context available." };
    const redirectUri = buildRedirectUri(request, provider.id);

    const state = generateState();
    const { verifier, challenge } = generatePkcePair();

    const { error: insertErr } = await supabaseAdmin.from("oauth_states").insert({
      state,
      workspace_id: data.workspaceId,
      user_id: userId,
      platform: provider.platform,
      code_verifier: verifier,
      redirect_to: "/app/accounts",
    });
    if (insertErr) return { ok: false as const, error: `Could not start flow: ${insertErr.message}` };

    const authorizeUrl = buildAuthorizeUrl({
      provider,
      credentials: creds,
      state,
      pkceChallenge: challenge,
      redirectUri,
    });

    return { ok: true as const, authorizeUrl };
  });

/** Disconnects a social account: clears tokens and flips api_configured off. */
export const disconnectAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => DisconnectSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("social_accounts")
      .update({
        api_configured: false,
        encrypted_access_token: null,
        access_token_iv: null,
        encrypted_refresh_token: null,
        refresh_token_iv: null,
        token_expires_at: null,
        provider_account_id: null,
        scopes: [],
        connected_at: null,
        last_token_refresh_at: null,
      })
      .eq("workspace_id", data.workspaceId)
      .eq("platform", data.provider);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });
