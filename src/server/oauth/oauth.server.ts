// Server-only OAuth helpers: PKCE generation, token exchange, profile fetch.
// All credential reads happen here so .functions.ts files can stay clean.

import { createHash, randomBytes } from "crypto";
import { encryptKey, decryptKey } from "@/server/byok/crypto.server";
import { OAUTH_PROVIDERS, type OAuthProviderConfig, type OAuthProviderId } from "./providers";

// ---------------- Public env probes ----------------

export interface ProviderCredentials {
  clientId: string;
  clientSecret: string;
}

export function getProviderCredentials(provider: OAuthProviderConfig): ProviderCredentials | null {
  const clientId = process.env[provider.clientIdEnv];
  const clientSecret = process.env[provider.clientSecretEnv];
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function isProviderConfigured(providerId: OAuthProviderId): boolean {
  return getProviderCredentials(OAUTH_PROVIDERS[providerId]) !== null;
}

// ---------------- PKCE ----------------

export function generatePkcePair(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(48));
  const challenge = base64url(createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

export function generateState(): string {
  return base64url(randomBytes(24));
}

function base64url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// ---------------- Redirect URI ----------------

/**
 * Build the absolute callback URL that providers will redirect to.
 * Reads the inbound request's origin so we work on preview, prod, and custom domains.
 */
export function buildRedirectUri(request: Request, providerId: OAuthProviderId): string {
  const url = new URL(request.url);
  // Honour the original host even when behind proxies that overwrote url.host.
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const host = forwardedHost ?? url.host;
  const proto = forwardedProto ?? url.protocol.replace(":", "");
  return `${proto}://${host}/api/public/oauth/${providerId}/callback`;
}

// ---------------- Authorize URL ----------------

export interface BuildAuthorizeUrlInput {
  provider: OAuthProviderConfig;
  credentials: ProviderCredentials;
  state: string;
  pkceChallenge: string;
  redirectUri: string;
}

export function buildAuthorizeUrl(input: BuildAuthorizeUrlInput): string {
  const u = new URL(input.provider.authorizeUrl);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", input.credentials.clientId);
  u.searchParams.set("redirect_uri", input.redirectUri);
  u.searchParams.set("scope", input.provider.scopes.join(" "));
  u.searchParams.set("state", input.state);
  if (input.provider.pkce) {
    u.searchParams.set("code_challenge", input.pkceChallenge);
    u.searchParams.set("code_challenge_method", "S256");
  }
  return u.toString();
}

// ---------------- Token exchange ----------------

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

export async function exchangeCodeForToken(args: {
  provider: OAuthProviderConfig;
  credentials: ProviderCredentials;
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: args.code,
    redirect_uri: args.redirectUri,
    client_id: args.credentials.clientId,
    code_verifier: args.codeVerifier,
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };

  // X uses HTTP Basic auth with client_id:client_secret. LinkedIn accepts client_secret in body.
  if (args.provider.id === "x") {
    const basic = Buffer.from(`${args.credentials.clientId}:${args.credentials.clientSecret}`).toString("base64");
    headers.Authorization = `Basic ${basic}`;
  } else {
    body.set("client_secret", args.credentials.clientSecret);
  }

  const res = await fetch(args.provider.tokenUrl, { method: "POST", headers, body });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Token exchange failed (${res.status}): ${text.slice(0, 300)}`);
  }
  try {
    return JSON.parse(text) as TokenResponse;
  } catch {
    throw new Error(`Token endpoint returned non-JSON: ${text.slice(0, 200)}`);
  }
}

export async function refreshAccessToken(args: {
  provider: OAuthProviderConfig;
  credentials: ProviderCredentials;
  refreshToken: string;
}): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: args.refreshToken,
    client_id: args.credentials.clientId,
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };

  if (args.provider.id === "x") {
    const basic = Buffer.from(`${args.credentials.clientId}:${args.credentials.clientSecret}`).toString("base64");
    headers.Authorization = `Basic ${basic}`;
  } else {
    body.set("client_secret", args.credentials.clientSecret);
  }

  const res = await fetch(args.provider.tokenUrl, { method: "POST", headers, body });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Token refresh failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as TokenResponse;
}

// ---------------- Profile fetch ----------------

export interface ProviderProfile {
  providerAccountId: string;
  displayName: string;
  handle?: string;
  avatarUrl?: string;
}

export async function fetchProviderProfile(
  provider: OAuthProviderConfig,
  accessToken: string,
): Promise<ProviderProfile> {
  const res = await fetch(provider.profileUrl, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Profile fetch failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const data = await res.json();

  if (provider.id === "linkedin") {
    // OIDC userinfo: { sub, name, given_name, family_name, picture, email }
    return {
      providerAccountId: String(data.sub ?? ""),
      displayName: data.name ?? data.given_name ?? "LinkedIn member",
      handle: data.email ?? undefined,
      avatarUrl: data.picture,
    };
  }

  if (provider.id === "x") {
    // /2/users/me: { data: { id, name, username, profile_image_url? } }
    const u = data?.data ?? {};
    return {
      providerAccountId: String(u.id ?? ""),
      displayName: u.name ?? u.username ?? "X user",
      handle: u.username ? `@${u.username}` : undefined,
      avatarUrl: u.profile_image_url,
    };
  }

  // Should be unreachable, but keep the type sound.
  return { providerAccountId: "", displayName: provider.label };
}

// ---------------- Token persistence helpers ----------------

export interface TokenBundleForDb {
  encrypted_access_token: string;
  access_token_iv: string;
  encrypted_refresh_token: string | null;
  refresh_token_iv: string | null;
  token_expires_at: string | null;
  scopes: string[];
}

export function buildTokenBundle(token: TokenResponse, fallbackScopes: string[]): TokenBundleForDb {
  const access = encryptKey(token.access_token);
  let refresh: { ciphertext: string; iv: string } | null = null;
  if (token.refresh_token) refresh = encryptKey(token.refresh_token);

  const expiresAt = token.expires_in
    ? new Date(Date.now() + token.expires_in * 1000).toISOString()
    : null;

  const scopes = token.scope ? token.scope.split(/[\s,]+/).filter(Boolean) : fallbackScopes;

  return {
    encrypted_access_token: access.ciphertext,
    access_token_iv: access.iv,
    encrypted_refresh_token: refresh?.ciphertext ?? null,
    refresh_token_iv: refresh?.iv ?? null,
    token_expires_at: expiresAt,
    scopes,
  };
}

export function decryptStoredToken(ciphertext: string | null, iv: string | null): string | null {
  if (!ciphertext || !iv) return null;
  try {
    return decryptKey(ciphertext, iv);
  } catch {
    return null;
  }
}
