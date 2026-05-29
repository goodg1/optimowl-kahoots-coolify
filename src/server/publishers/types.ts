import type { Platform } from "@/lib/platforms";

export interface PublishInput {
  caption: string;
  mediaUrls: string[]; // signed URLs to media
  postId: string;
  targetId: string;
  workspaceId: string;
}

export interface PublishResult {
  ok: boolean;
  remoteUrl?: string;
  errorMessage?: string;
  /** When true, target is moved to needs_manual instead of failed/published. */
  needsManual?: boolean;
}

export interface Publisher {
  platform: Platform;
  /** Whether real API credentials are wired up for this workspace. */
  isConfigured: (ctx: { workspaceId: string }) => Promise<boolean>;
  publish: (input: PublishInput) => Promise<PublishResult>;
}
