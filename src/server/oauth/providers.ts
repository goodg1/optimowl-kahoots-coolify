// Pure OAuth provider config. Safe to import on client and server.
// No env access here — see oauth.server.ts for client_id / client_secret reads.

import type { Platform } from "@/lib/platforms";

export type OAuthProviderId = "linkedin" | "x";

export interface OAuthProviderConfig {
  id: OAuthProviderId;
  platform: Platform;
  label: string;
  authorizeUrl: string;
  tokenUrl: string;
  /** Endpoint that returns the connected user's profile (for display name + handle). */
  profileUrl: string;
  scopes: string[];
  /** Whether the provider supports PKCE (required for X, recommended for LinkedIn). */
  pkce: boolean;
  clientIdEnv: string;
  clientSecretEnv: string;
  /** Where to find docs / dev portal. Shown in the UI when creds are missing. */
  developerPortal: string;
}

export const OAUTH_PROVIDERS: Record<OAuthProviderId, OAuthProviderConfig> = {
  linkedin: {
    id: "linkedin",
    platform: "linkedin",
    label: "LinkedIn",
    authorizeUrl: "https://www.linkedin.com/oauth/v2/authorization",
    tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
    profileUrl: "https://api.linkedin.com/v2/userinfo",
    // OpenID Connect "profile" + "w_member_social" for posting on the user's behalf.
    scopes: ["openid", "profile", "email", "w_member_social"],
    pkce: true,
    clientIdEnv: "LINKEDIN_CLIENT_ID",
    clientSecretEnv: "LINKEDIN_CLIENT_SECRET",
    developerPortal: "https://www.linkedin.com/developers/apps",
  },
  x: {
    id: "x",
    platform: "x",
    label: "X",
    authorizeUrl: "https://twitter.com/i/oauth2/authorize",
    tokenUrl: "https://api.twitter.com/2/oauth2/token",
    profileUrl: "https://api.twitter.com/2/users/me",
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
    pkce: true,
    clientIdEnv: "X_CLIENT_ID",
    clientSecretEnv: "X_CLIENT_SECRET",
    developerPortal: "https://developer.x.com/en/portal/dashboard",
  },
};

export function isOAuthProviderId(value: string): value is OAuthProviderId {
  return value === "linkedin" || value === "x";
}

/** Map a Platform to its provider config, if one exists. */
export function providerForPlatform(platform: Platform): OAuthProviderConfig | null {
  for (const p of Object.values(OAUTH_PROVIDERS)) {
    if (p.platform === platform) return p;
  }
  return null;
}
