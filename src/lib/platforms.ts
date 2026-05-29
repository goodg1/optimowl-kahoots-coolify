export type Platform = "x" | "linkedin" | "instagram" | "facebook" | "tiktok" | "threads";

export interface PlatformInfo {
  id: Platform;
  name: string;
  charLimit: number;
  shortLabel: string;
  composeIntentUrl: (text: string) => string | null;
  colorVar: string;
}

export const PLATFORMS: Record<Platform, PlatformInfo> = {
  x: {
    id: "x",
    name: "X",
    shortLabel: "X",
    charLimit: 280,
    composeIntentUrl: (text) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
    colorVar: "var(--platform-x)",
  },
  linkedin: {
    id: "linkedin",
    name: "LinkedIn",
    shortLabel: "in",
    charLimit: 3000,
    composeIntentUrl: () => `https://www.linkedin.com/feed/?shareActive=true`,
    colorVar: "var(--platform-linkedin)",
  },
  instagram: {
    id: "instagram",
    name: "Instagram",
    shortLabel: "IG",
    charLimit: 2200,
    composeIntentUrl: () => `https://www.instagram.com/`,
    colorVar: "var(--platform-instagram)",
  },
  facebook: {
    id: "facebook",
    name: "Facebook",
    shortLabel: "fb",
    charLimit: 63206,
    composeIntentUrl: (text) => `https://www.facebook.com/sharer/sharer.php?u=&quote=${encodeURIComponent(text)}`,
    colorVar: "var(--platform-facebook)",
  },
  tiktok: {
    id: "tiktok",
    name: "TikTok",
    shortLabel: "tt",
    charLimit: 2200,
    composeIntentUrl: () => `https://www.tiktok.com/upload`,
    colorVar: "var(--platform-tiktok)",
  },
  threads: {
    id: "threads",
    name: "Threads",
    shortLabel: "@",
    charLimit: 500,
    composeIntentUrl: (text) => `https://www.threads.net/intent/post?text=${encodeURIComponent(text)}`,
    colorVar: "var(--platform-threads)",
  },
};

export const PLATFORM_LIST: Platform[] = ["x", "linkedin", "instagram", "facebook", "tiktok", "threads"];
