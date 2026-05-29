import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import {
  Calendar,
  Sparkles,
  CheckCheck,
  Layers,
  Network,
  Repeat,
  Leaf,
  BarChart3,
  ShieldCheck,
  PenSquare,
  ArrowRight,
  Check,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/")({
  component: Landing,
  head: () => ({
    meta: [
      { title: "OptimOwl KaHoots — Plan, schedule, and ship social posts" },
      {
        name: "description",
        content:
          "An AI-assisted social scheduler for teams. One composer for X, LinkedIn, Instagram, Facebook, TikTok, and Threads — with pillars, approvals, evergreen, and analytics.",
      },
      { property: "og:title", content: "OptimOwl KaHoots — Social scheduling for teams" },
      {
        property: "og:description",
        content:
          "Plan a month in minutes. Tailor each post per platform. Approve, schedule, and ship — or copy/download for manual posting.",
      },
    ],
  }),
});

function Landing() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) navigate({ to: "/app/composer" });
  }, [loading, user, navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <Hero />
      <LogoStrip />
      <Features />
      <Workflow />
      <DeepFeatures />
      <Pricing />
      <FAQ />
      <CTA />
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 md:px-6">
        <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <Logo size={32} />
          <span className="font-display text-lg">OptimOwl <span className="text-primary">KaHoots</span></span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#workflow" className="hover:text-foreground">How it works</a>
          <a href="#pricing" className="hover:text-foreground">Pricing</a>
          <a href="#faq" className="hover:text-foreground">FAQ</a>
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/auth" className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline">
            Sign in
          </Link>
          <Button asChild size="sm">
            <Link to="/auth">Get started</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      {/* Background flourish */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[600px] bg-[radial-gradient(ellipse_at_top,_oklch(0.56_0.16_38_/_0.22),transparent_60%)]"
      />
      <div className="mx-auto max-w-6xl px-5 pb-12 pt-16 md:px-6 md:pt-24">
        <div className="text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-xs text-muted-foreground shadow-sm">
            <Sparkles className="h-3 w-3 text-primary" />
            AI-assisted social scheduling for teams
          </div>
          <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
            Plan, write, and ship<br />social posts as a team.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-balance text-muted-foreground md:text-lg">
            One composer for X, LinkedIn, Instagram, Facebook, TikTok, and Threads. Approve, schedule, and auto-publish — or copy/download for manual posting.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link to="/auth">
                Start free <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="#workflow">See how it works</a>
            </Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Free forever for solo creators · No credit card · 2-minute setup
          </p>
        </div>

        {/* Product mock */}
        <div className="mt-14 rounded-2xl border border-border bg-card p-2 shadow-2xl shadow-primary/10">
          <div className="rounded-xl border border-border bg-background">
            <div className="flex items-center gap-1.5 border-b border-border px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-destructive/60" />
              <span className="h-2.5 w-2.5 rounded-full bg-yellow-500/60" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/60" />
              <span className="ml-3 text-xs text-muted-foreground">optimowl.app/composer</span>
            </div>
            <div className="grid gap-4 p-5 md:grid-cols-[1fr_280px]">
              <div className="rounded-lg border border-border bg-card p-4">
                <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
                  <PenSquare className="h-3.5 w-3.5" /> New post
                </div>
                <div className="space-y-2">
                  <div className="h-3 w-3/4 rounded bg-muted" />
                  <div className="h-3 w-full rounded bg-muted" />
                  <div className="h-3 w-5/6 rounded bg-muted" />
                  <div className="h-3 w-2/3 rounded bg-muted" />
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {["X", "LinkedIn", "Instagram", "Threads"].map((p) => (
                    <span key={p} className="rounded-md border border-border bg-secondary px-2 py-0.5 text-[11px]">
                      {p}
                    </span>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <div className="rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">Pillars</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { n: "Education", c: "oklch(0.56 0.16 38)" },
                      { n: "Behind-the-scenes", c: "oklch(0.45 0.05 200)" },
                      { n: "Product", c: "oklch(0.78 0.15 78)" },
                    ].map((p) => (
                      <span
                        key={p.n}
                        className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px]"
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.c }} />
                        {p.n}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
                    Schedule
                  </div>
                  <div className="text-sm font-medium">Tue, 10:00 AM</div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full w-2/3 bg-primary" />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">Aligned with best posting time</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function LogoStrip() {
  const platforms = ["X", "LinkedIn", "Instagram", "Facebook", "TikTok", "Threads"];
  return (
    <section className="border-y border-border/60 bg-secondary/40 py-6">
      <div className="mx-auto max-w-6xl px-5 md:px-6">
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-sm text-muted-foreground">
          <span className="text-xs uppercase tracking-wider">Publish to</span>
          {platforms.map((p) => (
            <span key={p} className="font-medium tracking-tight">{p}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

const FEATURES = [
  { i: Layers, t: "One composer", d: "Tailor each post per platform with live previews and per-network caption diffs." },
  { i: Calendar, t: "Calendar + queue", d: "Drag, reschedule, and see everything across the month at a glance." },
  { i: Network, t: "Content pillars", d: "Group posts by theme. Track balance so no pillar gets neglected." },
  { i: Repeat, t: "Recurring templates", d: "Weekly newsletter? Friday quote? Schedule it once, forever." },
  { i: Leaf, t: "Evergreen library", d: "Recycle your best posts on a cooldown. The autofill keeps the queue alive." },
  { i: ShieldCheck, t: "Approvals", d: "Editors draft, approvers review, then it ships. Threaded comments and mentions." },
  { i: BarChart3, t: "Analytics", d: "Per-pillar performance, best posting times, and evergreen retire/promote nudges." },
  { i: Sparkles, t: "AI-assisted", d: "Generate captions, hashtags, and post images in your brand voice." },
];

function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl px-5 py-20 md:px-6">
      <div className="mb-12 text-center">
        <h2 className="text-balance text-3xl font-semibold tracking-tight md:text-4xl">
          Everything a small team needs to ship consistently.
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
          OptimOwl KaHoots packs the planning, writing, approving, and analytics into one calm interface.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <div
            key={f.t}
            className="group rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-lg hover:shadow-primary/5"
          >
            <div className="mb-3 grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
              <f.i className="h-4.5 w-4.5" />
            </div>
            <div className="font-medium">{f.t}</div>
            <div className="mt-1 text-sm text-muted-foreground">{f.d}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Workflow() {
  const steps = [
    { n: "01", t: "Set your voice", d: "A two-minute wizard captures niche, audience, and adjectives. The AI uses it for every caption." },
    { n: "02", t: "Define your pillars", d: "Three to five themes you want to be known for. KaHoots balances them automatically." },
    { n: "03", t: "Plan a month", d: "Generate proposals across pillars and best times. Review, edit, commit." },
    { n: "04", t: "Approve & ship", d: "Reviewers sign off. KaHoots publishes — or hands you a clean copy/download for manual posting." },
  ];
  return (
    <section id="workflow" className="border-y border-border/60 bg-secondary/30 py-20">
      <div className="mx-auto max-w-6xl px-5 md:px-6">
        <div className="mb-12 text-center">
          <h2 className="text-balance text-3xl font-semibold tracking-tight md:text-4xl">From blank page to published in under five minutes.</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">A flow that respects how teams actually work.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <div key={s.n} className="rounded-xl border border-border bg-card p-5">
              <div className="text-xs font-mono text-primary">{s.n}</div>
              <div className="mt-2 font-semibold">{s.t}</div>
              <div className="mt-1 text-sm text-muted-foreground">{s.d}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DeepFeatures() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-24 md:px-6">
      <div className="grid gap-12 md:grid-cols-2 md:items-center">
        <div>
          <div className="text-xs uppercase tracking-wider text-primary">Composer</div>
          <h3 className="mt-2 text-3xl font-semibold tracking-tight">Write once. Tailor everywhere.</h3>
          <p className="mt-3 text-muted-foreground">
            One canvas, per-platform overrides. See exactly how your post will render on X, LinkedIn, Instagram, Facebook, TikTok, and Threads as you type — character counts, link previews, and image crops included.
          </p>
          <ul className="mt-6 space-y-2 text-sm">
            {[
              "Per-platform caption diffs",
              "Image generation in your brand colors",
              "Hashtag and CTA helpers",
              "Manual-publish fallback with one-click copy/download",
            ].map((x) => (
              <li key={x} className="flex items-center gap-2">
                <Check className="h-4 w-4 text-primary" /> {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-xl shadow-primary/5">
          <div className="space-y-3">
            {["X", "LinkedIn", "Instagram"].map((p, i) => (
              <div key={p} className="rounded-lg border border-border bg-background p-3">
                <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
                  <span>{p}</span>
                  <span>{[280, 3000, 2200][i]} ch</span>
                </div>
                <div className="space-y-1.5">
                  <div className="h-2.5 w-full rounded bg-muted" />
                  <div className="h-2.5 w-5/6 rounded bg-muted" />
                  <div className="h-2.5 w-3/4 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-24 grid gap-12 md:grid-cols-2 md:items-center">
        <div className="order-last rounded-xl border border-border bg-card p-5 shadow-xl shadow-primary/5 md:order-first">
          <div className="grid grid-cols-7 gap-1.5 text-[10px]">
            {Array.from({ length: 35 }).map((_, i) => {
              const intensity = (i * 13) % 5;
              return (
                <div
                  key={i}
                  className="aspect-square rounded"
                  style={{
                    background: `oklch(0.56 0.16 38 / ${0.08 + intensity * 0.18})`,
                  }}
                />
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[
              { v: "+38%", l: "Engagement" },
              { v: "Tue 10am", l: "Best time" },
              { v: "Education", l: "Top pillar" },
            ].map((x) => (
              <div key={x.l} className="rounded-lg border border-border bg-background p-3">
                <div className="text-base font-semibold">{x.v}</div>
                <div className="text-[11px] text-muted-foreground">{x.l}</div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wider text-primary">Analytics</div>
          <h3 className="mt-2 text-3xl font-semibold tracking-tight">Learn what's working. Do more of it.</h3>
          <p className="mt-3 text-muted-foreground">
            Per-pillar performance, weekday × hour heatmaps, and evergreen suggestions feed the recommender — so the next month's plan gets better on its own.
          </p>
          <ul className="mt-6 space-y-2 text-sm">
            {[
              "Top-performing pillars surface more often",
              "Under-performing evergreens auto-retire",
              "Best-time hints drive scheduling",
              "Promote top posts to the evergreen library",
            ].map((x) => (
              <li key={x} className="flex items-center gap-2">
                <Check className="h-4 w-4 text-primary" /> {x}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  const tiers = [
    {
      name: "Free",
      price: "$0",
      tag: "for solo creators",
      cta: "Start free",
      features: [
        "1 workspace",
        "Up to 30 scheduled posts / mo",
        "2 connected accounts",
        "AI captions + image gen",
        "Calendar, queue, pillars",
      ],
      featured: false,
    },
    {
      name: "Pro",
      price: "Coming soon",
      tag: "for teams that ship daily",
      cta: "Join the waitlist",
      features: [
        "Unlimited scheduled posts",
        "All connected accounts",
        "Approvals & multi-seat",
        "Recurring + evergreen autofill",
        "Analytics & best-time hints",
      ],
      featured: true,
    },
  ];
  return (
    <section id="pricing" className="border-y border-border/60 bg-secondary/30 py-20">
      <div className="mx-auto max-w-5xl px-5 md:px-6">
        <div className="mb-12 text-center">
          <h2 className="text-balance text-3xl font-semibold tracking-tight md:text-4xl">Free while we ship. Honest from day one.</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            OptimOwl KaHoots is in active development. Use everything for free now — paid plans arrive when the product earns them.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {tiers.map((t) => (
            <div
              key={t.name}
              className={`rounded-2xl border p-7 ${
                t.featured ? "border-primary/40 bg-card shadow-lg shadow-primary/10" : "border-border bg-card"
              }`}
            >
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-sm font-medium">{t.name}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{t.tag}</div>
                </div>
                <div className="text-2xl font-semibold tracking-tight">{t.price}</div>
              </div>
              <ul className="mt-5 space-y-2 text-sm">
                {t.features.map((f) => (
                  <li key={f} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-primary" /> {f}
                  </li>
                ))}
              </ul>
              <Button
                asChild
                className="mt-6 w-full"
                variant={t.featured ? "default" : "outline"}
              >
                <Link to="/auth">{t.cta}</Link>
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FAQ() {
  const items = [
    {
      q: "Which platforms can OptimOwl KaHoots publish to?",
      a: "X, LinkedIn, Instagram, Facebook, TikTok, and Threads. Direct OAuth for X and LinkedIn is rolling out — every other platform supports a one-click copy/download flow today.",
    },
    {
      q: "Do I need to bring my own AI key?",
      a: "No. KaHoots includes AI for captions, hashtags, and image generation. You can plug in your own provider in workspace settings if you'd rather.",
    },
    {
      q: "Can my whole team use it?",
      a: "Yes — workspaces support multiple seats with roles (owner, admin, editor, approver, viewer), threaded comments, and an approvals queue.",
    },
    {
      q: "What if a publish fails?",
      a: "Failures land in the queue with a retry button and a manual-publish fallback (copy + download media), so a missed post never blocks a launch.",
    },
    {
      q: "Is my data safe?",
      a: "Workspaces are isolated by row-level security. OAuth tokens are encrypted at rest. You can export or delete your data at any time.",
    },
  ];
  return (
    <section id="faq" className="mx-auto max-w-3xl px-5 py-20 md:px-6">
      <div className="mb-10 text-center">
        <h2 className="text-balance text-3xl font-semibold tracking-tight md:text-4xl">Frequently asked</h2>
      </div>
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {items.map((it) => (
          <details key={it.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
              {it.q}
              <span className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-sm text-muted-foreground">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 md:px-6">
      <div className="overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/15 via-background to-background p-10 text-center md:p-16">
        <Users className="mx-auto h-8 w-8 text-primary" />
        <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight md:text-4xl">
          Bring your team. Ship more, stress less.
        </h2>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">
          Two minutes to set up. Free while we build. No credit card required.
        </p>
        <Button asChild size="lg" className="mt-6">
          <Link to="/auth">
            Start free <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between md:px-6">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <Logo size={22} />
          <span className="font-display tracking-tight">OptimOwl <span className="text-primary">KaHoots</span></span>
        </div>
        <div>© {new Date().getFullYear()} OptimOwl Technologies LLP. All rights reserved.</div>
        <div className="flex items-center gap-4">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#pricing" className="hover:text-foreground">Pricing</a>
          <Link to="/auth" className="hover:text-foreground">Sign in</Link>
        </div>
      </div>
    </footer>
  );
}
