import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import { WorkspaceProvider } from "@/lib/workspace";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Page not found</h2>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "OptimOwl KaHoots — Plan, schedule, and ship social posts" },
      { name: "description", content: "A calm, team-friendly social media scheduler with AI-assisted writing, multi-platform previews, and a graceful manual-publish fallback." },
      { property: "og:title", content: "OptimOwl KaHoots — Social scheduling for teams" },
      { property: "og:description", content: "Plan, write, and schedule across X, LinkedIn, Instagram, Facebook, TikTok, and Threads." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/favicon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700;800&display=swap" },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function ThemeMount() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const t = typeof window !== "undefined" ? localStorage.getItem("theme") : null;
    if (t === "dark") document.documentElement.classList.add("dark");
  }, []);
  return mounted ? null : null;
}

function RootComponent() {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <ThemeMount />
        <Outlet />
        <Toaster richColors position="top-right" />
      </WorkspaceProvider>
    </AuthProvider>
  );
}
