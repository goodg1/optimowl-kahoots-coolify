// Publisher registry. Each platform exports an object satisfying the Publisher
// interface. When real API credentials get wired in later, only the matching
// file changes — the cron loop and UI stay the same. Swapping pg_cron for
// Inngest later means changing the caller of dispatchPublish, not these files.
import type { Platform } from "@/lib/platforms";
import type { Publisher, PublishInput, PublishResult } from "./types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function notConfigured(): Promise<boolean> {
  return false;
}

async function manualResult(): Promise<PublishResult> {
  return { ok: false, needsManual: true };
}

/**
 * For OAuth-backed publishers (LinkedIn, X), "configured" means a valid token row
 * exists in social_accounts AND the server has client credentials in env.
 * Until the publish() implementations are wired, this still returns needsManual.
 */
async function hasConnectedAccount(
  platform: Platform,
  workspaceId: string,
): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("social_accounts")
    .select("api_configured, encrypted_access_token")
    .eq("workspace_id", workspaceId)
    .eq("platform", platform)
    .maybeSingle();
  return !!(data?.api_configured && data?.encrypted_access_token);
}

const xPublisher: Publisher = {
  platform: "x",
  // Phase 5a: connection works, but publish() is still a stub. Return false so
  // posts route to needs_manual until the publish implementation lands.
  isConfigured: notConfigured,
  publish: async (input) => {
    const connected = await hasConnectedAccount("x", input.workspaceId);
    return {
      ok: false,
      needsManual: true,
      errorMessage: connected
        ? "X account connected, but publishing is not yet enabled."
        : "X account not connected.",
    };
  },
};
const linkedinPublisher: Publisher = {
  platform: "linkedin",
  isConfigured: notConfigured,
  publish: async (input) => {
    const connected = await hasConnectedAccount("linkedin", input.workspaceId);
    return {
      ok: false,
      needsManual: true,
      errorMessage: connected
        ? "LinkedIn account connected, but publishing is not yet enabled."
        : "LinkedIn account not connected.",
    };
  },
};
const instagramPublisher: Publisher = {
  platform: "instagram",
  isConfigured: notConfigured,
  publish: manualResult,
};
const facebookPublisher: Publisher = {
  platform: "facebook",
  isConfigured: notConfigured,
  publish: manualResult,
};
const tiktokPublisher: Publisher = {
  platform: "tiktok",
  isConfigured: notConfigured,
  publish: manualResult,
};
const threadsPublisher: Publisher = {
  platform: "threads",
  isConfigured: notConfigured,
  publish: manualResult,
};

export const publishers: Record<Platform, Publisher> = {
  x: xPublisher,
  linkedin: linkedinPublisher,
  instagram: instagramPublisher,
  facebook: facebookPublisher,
  tiktok: tiktokPublisher,
  threads: threadsPublisher,
};

export async function dispatchPublish(
  platform: Platform,
  input: PublishInput,
): Promise<PublishResult> {
  const pub = publishers[platform];
  const configured = await pub.isConfigured({ workspaceId: input.workspaceId });
  if (!configured) return { ok: false, needsManual: true };
  try {
    return await pub.publish(input);
  } catch (e: any) {
    return { ok: false, errorMessage: e?.message ?? "Unknown error" };
  }
}

const MAX_ATTEMPTS = 3;

export interface DueTargetRow {
  id: string;
  post_id: string;
  workspace_id: string;
  platform: Platform;
  caption: string;
  attempts: number;
}

/**
 * Process a single due target. Updates post_targets row + returns result.
 * Used by both the cron webhook and any future Inngest worker.
 */
export async function processTarget(target: DueTargetRow) {
  // Mark processing
  await supabaseAdmin
    .from("post_targets")
    .update({ status: "publishing" })
    .eq("id", target.id);

  // Gather media as signed URLs (1h)
  const { data: media } = await supabaseAdmin
    .from("post_media")
    .select("storage_path")
    .eq("post_id", target.post_id)
    .order("position", { ascending: true });
  const mediaUrls: string[] = [];
  for (const m of media ?? []) {
    const { data: signed } = await supabaseAdmin.storage
      .from("post-media")
      .createSignedUrl(m.storage_path, 60 * 60);
    if (signed?.signedUrl) mediaUrls.push(signed.signedUrl);
  }

  const result = await dispatchPublish(target.platform, {
    caption: target.caption,
    mediaUrls,
    postId: target.post_id,
    targetId: target.id,
    workspaceId: target.workspace_id,
  });

  if (result.ok) {
    await supabaseAdmin
      .from("post_targets")
      .update({
        status: "published",
        remote_url: result.remoteUrl ?? null,
        published_at: new Date().toISOString(),
        error_message: null,
      })
      .eq("id", target.id);
    return { id: target.id, status: "published" };
  }

  if (result.needsManual) {
    await supabaseAdmin
      .from("post_targets")
      .update({
        status: "needs_manual",
        error_message:
          "API not configured for this platform. Post manually from the queue.",
      })
      .eq("id", target.id);
    // Notify post author
    const { data: post } = await supabaseAdmin
      .from("posts")
      .select("author_id, base_caption")
      .eq("id", target.post_id)
      .maybeSingle();
    if (post?.author_id) {
      await supabaseAdmin.from("notifications").insert({
        user_id: post.author_id,
        workspace_id: target.workspace_id,
        title: `Manual post needed: ${target.platform}`,
        body: (post.base_caption ?? "").slice(0, 140),
        link: "/app/queue",
      });
    }
    return { id: target.id, status: "needs_manual" };
  }

  // Real failure — retry up to MAX_ATTEMPTS
  const nextAttempts = target.attempts + 1;
  if (nextAttempts >= MAX_ATTEMPTS) {
    await supabaseAdmin
      .from("post_targets")
      .update({
        status: "failed",
        attempts: nextAttempts,
        error_message: result.errorMessage ?? "Publish failed",
      })
      .eq("id", target.id);
    const { data: post } = await supabaseAdmin
      .from("posts")
      .select("author_id")
      .eq("id", target.post_id)
      .maybeSingle();
    if (post?.author_id) {
      await supabaseAdmin.from("notifications").insert({
        user_id: post.author_id,
        workspace_id: target.workspace_id,
        title: `Publish failed on ${target.platform}`,
        body: result.errorMessage ?? "After 3 attempts.",
        link: "/app/queue",
      });
    }
    return { id: target.id, status: "failed" };
  }

  // Re-queue for next cron tick
  await supabaseAdmin
    .from("post_targets")
    .update({
      status: "pending",
      attempts: nextAttempts,
      error_message: result.errorMessage ?? null,
    })
    .eq("id", target.id);
  return { id: target.id, status: "retry" };
}
