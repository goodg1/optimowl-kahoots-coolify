// OAuth callback. Providers redirect the user's browser here with ?code= & ?state=.
// We:
//  1) look up the state row (proves identity + recovers PKCE verifier)
//  2) exchange the code for tokens
//  3) fetch the user's provider profile
//  4) upsert into social_accounts (encrypted tokens, api_configured = true)
//  5) redirect the user back to /app/accounts with a status query param
//
// This route is under /api/public so it bypasses Lovable's auth wall — security
// is enforced by the opaque state token + PKCE verifier.

import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { OAUTH_PROVIDERS, isOAuthProviderId } from "@/server/oauth/providers";
import {
  buildRedirectUri,
  buildTokenBundle,
  exchangeCodeForToken,
  fetchProviderProfile,
  getProviderCredentials,
} from "@/server/oauth/oauth.server";

function redirect(to: string): Response {
  return new Response(null, { status: 302, headers: { Location: to } });
}

function bounceBack(status: "ok" | "error", message?: string, provider?: string): Response {
  const params = new URLSearchParams({ oauth: status });
  if (provider) params.set("provider", provider);
  if (message) params.set("message", message.slice(0, 300));
  return redirect(`/app/accounts?${params.toString()}`);
}

export const Route = createFileRoute("/api/public/oauth/$provider/callback")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const providerId = params.provider;
        if (!isOAuthProviderId(providerId)) {
          return bounceBack("error", `Unknown provider: ${providerId}`);
        }

        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const errorParam = url.searchParams.get("error");
        const errorDesc = url.searchParams.get("error_description");

        if (errorParam) {
          return bounceBack("error", `${errorParam}${errorDesc ? `: ${errorDesc}` : ""}`, providerId);
        }
        if (!code || !state) {
          return bounceBack("error", "Missing code or state in callback.", providerId);
        }

        // 1) Look up + consume state row
        const { data: stateRow, error: stateErr } = await supabaseAdmin
          .from("oauth_states")
          .select("workspace_id, user_id, platform, code_verifier, expires_at, redirect_to")
          .eq("state", state)
          .maybeSingle();

        if (stateErr || !stateRow) {
          return bounceBack("error", "OAuth state not found or already used.", providerId);
        }
        if (new Date(stateRow.expires_at).getTime() < Date.now()) {
          await supabaseAdmin.from("oauth_states").delete().eq("state", state);
          return bounceBack("error", "OAuth state expired. Try again.", providerId);
        }
        if (stateRow.platform !== providerId) {
          return bounceBack("error", "Provider mismatch.", providerId);
        }
        // Single-use: delete immediately
        await supabaseAdmin.from("oauth_states").delete().eq("state", state);

        const provider = OAUTH_PROVIDERS[providerId];
        const creds = getProviderCredentials(provider);
        if (!creds) {
          return bounceBack("error", `${provider.label} credentials not configured on the server.`, providerId);
        }

        const redirectUri = buildRedirectUri(request, providerId);

        // 2) Token exchange
        let token;
        try {
          token = await exchangeCodeForToken({
            provider,
            credentials: creds,
            code,
            codeVerifier: stateRow.code_verifier,
            redirectUri,
          });
        } catch (e: any) {
          return bounceBack("error", e?.message ?? "Token exchange failed.", providerId);
        }

        // 3) Profile
        let profile;
        try {
          profile = await fetchProviderProfile(provider, token.access_token);
        } catch (e: any) {
          return bounceBack("error", e?.message ?? "Could not load profile.", providerId);
        }

        // 4) Persist
        const bundle = buildTokenBundle(token, provider.scopes);

        // Find existing row (handle_new_user pre-creates one per platform).
        const { data: existing } = await supabaseAdmin
          .from("social_accounts")
          .select("id")
          .eq("workspace_id", stateRow.workspace_id)
          .eq("platform", providerId)
          .maybeSingle();

        const payload = {
          ...bundle,
          provider_account_id: profile.providerAccountId || null,
          display_name: profile.displayName,
          handle: profile.handle ?? null,
          avatar_url: profile.avatarUrl ?? null,
          api_configured: true,
          connected_by: stateRow.user_id,
          connected_at: new Date().toISOString(),
          last_token_refresh_at: new Date().toISOString(),
          last_publish_error: null,
        };

        if (existing) {
          const { error: updErr } = await supabaseAdmin
            .from("social_accounts")
            .update(payload)
            .eq("id", existing.id);
          if (updErr) return bounceBack("error", updErr.message, providerId);
        } else {
          const { error: insErr } = await supabaseAdmin.from("social_accounts").insert({
            workspace_id: stateRow.workspace_id,
            platform: providerId,
            ...payload,
          });
          if (insErr) return bounceBack("error", insErr.message, providerId);
        }

        return bounceBack("ok", `${provider.label} connected as ${profile.displayName}.`, providerId);
      },
    },
  },
});
