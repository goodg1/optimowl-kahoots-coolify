import { createFileRoute, Outlet, Link, useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useWorkspace } from "@/lib/workspace";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  PenSquare,
  Calendar,
  ListChecks,
  ShieldCheck,
  BarChart3,
  Plug,
  Settings,
  ChevronsUpDown,
  LogOut,
  Moon,
  Sun,
  Network,
  Repeat,
  Leaf,
  Menu,
} from "lucide-react";
import { NotificationsBell } from "@/components/notifications-bell";
import { OnboardingGate } from "@/components/onboarding";
import { Logo } from "@/components/brand/logo";

export const Route = createFileRoute("/app")({
  component: AppLayout,
});

const NAV = [
  { to: "/app/composer", label: "Composer", icon: PenSquare },
  { to: "/app/calendar", label: "Calendar", icon: Calendar },
  { to: "/app/queue", label: "Queue", icon: ListChecks },
  { to: "/app/pillars", label: "Pillars", icon: Network },
  { to: "/app/recurring", label: "Recurring", icon: Repeat },
  { to: "/app/evergreen", label: "Evergreen", icon: Leaf },
  { to: "/app/approvals", label: "Approvals", icon: ShieldCheck },
  { to: "/app/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/app/accounts", label: "Accounts", icon: Plug },
  { to: "/app/settings", label: "Settings", icon: Settings },
] as const;

function AppLayout() {
  const { user, loading, signOut } = useAuth();
  const { current, workspaces, setCurrent } = useWorkspace();
  const nav = useNavigate();
  const loc = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth" });
  }, [loading, user, nav]);

  // close drawer on route change
  useEffect(() => { setMobileOpen(false); }, [loc.pathname]);

  if (loading || !user) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading…</div>;
  }

  const sidebarBody = (
    <>
      <div className="px-4 pt-5 pb-3">
        <Link to="/app/composer" className="flex items-center gap-2 font-semibold">
          <Logo size={28} />
          <span className="font-display tracking-tight">OptimOwl <span className="text-primary">KaHoots</span></span>
        </Link>
      </div>

      <div className="px-3 pb-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center justify-between gap-2 rounded-md border border-sidebar-border bg-card px-3 py-2 text-left text-sm hover:bg-sidebar-accent">
              <div className="min-w-0">
                <div className="truncate font-medium">{current?.name ?? "Select workspace"}</div>
                <div className="text-xs capitalize text-muted-foreground">{current?.role}</div>
              </div>
              <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
            {workspaces.map((w) => (
              <DropdownMenuItem key={w.id} onSelect={() => setCurrent(w)}>
                {w.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <nav className="flex-1 space-y-0.5 px-2">
        {NAV.map((item) => {
          const active = loc.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                  : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{user.email}</div>
          </div>
          <div className="flex items-center gap-1">
            <NotificationsBell />
            <ThemeToggle />
            <Button variant="ghost" size="icon" onClick={() => signOut()} title="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="grid min-h-screen md:grid-cols-[240px_1fr] bg-background">
      <aside className="hidden border-r border-sidebar-border bg-sidebar md:flex md:flex-col">
        {sidebarBody}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col bg-sidebar p-0">
              {sidebarBody}
            </SheetContent>
          </Sheet>
          <Link to="/app/composer" className="flex items-center gap-2 font-semibold">
            <Logo size={22} />
            <span className="text-sm font-display tracking-tight">OptimOwl <span className="text-primary">KaHoots</span></span>
          </Link>
        </div>
        <div className="flex items-center gap-1">
          <NotificationsBell />
          <ThemeToggle />
        </div>
      </header>

      <main className="min-w-0">
        <Outlet />
      </main>

      <OnboardingGate />
    </div>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(typeof document !== "undefined" && document.documentElement.classList.contains("dark"));
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  };
  return (
    <Button variant="ghost" size="icon" onClick={toggle} title="Toggle theme">
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
