// Server-only encryption for BYOK API keys.
// Uses AES-256-GCM with a workspace secret. If BYOK_ENCRYPTION_KEY is missing,
// falls back to a dev-only static key so the feature still works (with a console warning).
// In production, set BYOK_ENCRYPTION_KEY (32+ char random string) as a secret.

import { createCipheriv, createDecipheriv, randomBytes, createHash } from "crypto";

const ALG = "aes-256-gcm";

function getKey(): Buffer {
  const raw = process.env.BYOK_ENCRYPTION_KEY;
  if (!raw) {
    // Dev fallback. Logs a warning so it's obvious to set in prod.
    if (!(globalThis as any).__byok_warned) {
      console.warn(
        "[BYOK] BYOK_ENCRYPTION_KEY is not set. Using a derived dev key. Add the secret in production.",
      );
      (globalThis as any).__byok_warned = true;
    }
    return createHash("sha256").update("stride-dev-fallback-byok-key-please-rotate").digest();
  }
  return createHash("sha256").update(raw).digest();
}

export function encryptKey(plaintext: string): { ciphertext: string; iv: string } {
  const key = getKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALG, key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Pack ciphertext + tag together (tag is 16 bytes).
  return {
    ciphertext: Buffer.concat([enc, tag]).toString("base64"),
    iv: iv.toString("base64"),
  };
}

export function decryptKey(ciphertext: string, ivB64: string): string {
  const key = getKey();
  const iv = Buffer.from(ivB64, "base64");
  const buf = Buffer.from(ciphertext, "base64");
  const tag = buf.subarray(buf.length - 16);
  const enc = buf.subarray(0, buf.length - 16);
  const decipher = createDecipheriv(ALG, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

export function maskKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}
