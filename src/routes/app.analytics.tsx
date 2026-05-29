import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/lib/workspace";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { ArrowDownToLine, ArrowUpRight, Eye, Heart, Leaf, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import {
  loadAnalyticsOverview,
  loadPillarPerformance,
  loadBestPostingTimes,
  loadTopPosts,
  loadEvergreenSuggestions,
  retireEvergreenItem,
  promotePostToEvergreen,
  seedDemoMetrics,
  type OverviewStats,
} from "@/server/analytics.functions";

export const Route = createFileRoute("/app/analytics")({
  head: () => ({ meta: [{ title: "Analytics — OptimOwl KaHoots" }] }),
  component: AnalyticsPage,
});

type Range = 7 | 30 | 90;

function AnalyticsPage() {
  const { current } = useWorkspace();
  const [range, setRange] = useState<Range>(30);
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [pillars, setPillars] = useState<Awaited<ReturnType<typeof loadPillarPerformance>>["rows"]>([]);
  const [times, setTimes] = useState<Awaited<ReturnType<typeof loadBestPostingTimes>>["rows"]>([]);
  const [topPosts, setTopPosts] = useState<Awaited<ReturnType<typeof loadTopPosts>>["rows"]>([]);
  const [suggestions, setSuggestions] = useState<Awaited<ReturnType<typeof loadEvergreenSuggestions>>>({ retire: [], promote: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!current) return;
    setLoading(true);
    try {
      const [ov, pp, bt, tp, sg] = await Promise.all([
        loadAnalyticsOverview({ data: { workspaceId: current.id, days: range } }),
        loadPillarPerformance({ data: { workspaceId: current.id, days: range } }),
        loadBestPostingTimes({ data: { workspaceId: current.id, days: 90 } }),
        loadTopPosts({ data: { workspaceId: current.id, days: range, limit: 8 } }),
        loadEvergreenSuggestions({ data: { workspaceId: current.id } }),
      ]);
      setOverview(ov);
      setPillars(pp.rows);
      setTimes(bt.rows);
      setTopPosts(tp.rows);
      setSuggestions(sg);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, range]);

  const seedDemo = async () => {
    if (!current) return;
    setBusy(true);
    try {
      const r = await seedDemoMetrics({ data: { workspaceId: current.id } });
      if (!r.ok) throw new Error(r.error);
      if (r.inserted === 0) {
        toast.info("No published posts to seed. Publish a few first.");
      } else {
        toast.success(`Seeded ${r.inserted} demo metric snapshots`);
        load();
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to seed");
    } finally {
      setBusy(false);
    }
  };

  const hasMetrics = (overview?.totalImpressions ?? 0) > 0;

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Analytics</h1>
          <p className="text-xs text-muted-foreground">
            Performance signal feeds the recommender — under-performing pillars surface less often, top posts get promoted.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Tabs value={String(range)} onValueChange={(v) => setRange(Number(v) as Range)}>
            <TabsList>
              <TabsTrigger value="7">7d</TabsTrigger>
              <TabsTrigger value="30">30d</TabsTrigger>
              <TabsTrigger value="90">90d</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="outline" size="sm" onClick={seedDemo} disabled={busy}>
            <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Seed demo
          </Button>
        </div>
      </header>

      {!hasMetrics && (
        <div className="mb-6 rounded-lg border border-dashed border-border bg-muted/30 p-4 text-xs text-muted-foreground">
          No engagement data yet. Once a platform API is connected, metrics ingest automatically. Use{" "}
          <span className="font-medium">Seed demo</span> to populate realistic numbers from your published posts.
        </div>
      )}

      {/* Stat cards */}
      <div className="mb-6 grid gap-3 md:grid-cols-4">
        <Stat label="Published" value={overview?.publishedInWindow ?? 0} hint={`in ${range}d window`} />
        <Stat label="Impressions" value={fmt(overview?.totalImpressions ?? 0)} icon={<Eye className="h-3.5 w-3.5" />} />
        <Stat label="Engagements" value={fmt(overview?.totalEngagements ?? 0)} icon={<Heart className="h-3.5 w-3.5" />} />
        <Stat
          label="Avg engagement rate"
          value={`${((overview?.avgEngagementRate ?? 0) * 100).toFixed(2)}%`}
          hint="(likes + comments + shares) / impressions"
        />
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-3">
        <SmallStat label="Drafts" value={overview?.drafts ?? 0} />
        <SmallStat label="Scheduled" value={overview?.scheduled ?? 0} />
        <SmallStat label="Needs manual" value={overview?.needsManual ?? 0} tone={overview?.needsManual ? "warn" : "muted"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PillarPerformanceCard rows={pillars} loading={loading} />
        <BestTimesCard rows={times} loading={loading} />
      </div>

      <TopPostsCard rows={topPosts} loading={loading} className="mt-4" />

      <SuggestionsCards
        suggestions={suggestions}
        workspaceId={current?.id}
        onChange={load}
        className="mt-4"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bits
// ---------------------------------------------------------------------------

function Stat({ label, value, hint, icon }: { label: string; value: string | number; hint?: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-elegant">
      <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
        {icon} {label}
      </div>
      <div className="mt-2 text-3xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function SmallStat({ label, value, tone = "muted" }: { label: string; value: number; tone?: "muted" | "warn" }) {
  const valueClass = tone === "warn" && value > 0 ? "text-warning" : "";
  return (
    <div className="rounded-md border border-border bg-card px-4 py-3">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold tabular-nums ${valueClass}`}>{value}</div>
    </div>
  );
}

function PillarPerformanceCard({
  rows,
  loading,
}: {
  rows: Array<{
    pillar_id: string;
    name: string;
    color: string;
    post_count: number;
    avg_engagement_rate: number;
    total_impressions: number;
    total_engagements: number;
  }>;
  loading: boolean;
}) {
  const max = useMemo(
    () => Math.max(0.0001, ...rows.map((r) => Number(r.avg_engagement_rate) || 0)),
    [rows],
  );

  return (
    <Card className="p-5">
      <h3 className="mb-1 text-sm font-semibold">Pillar performance</h3>
      <p className="mb-4 text-xs text-muted-foreground">Average engagement rate per pillar.</p>
      {loading ? (
        <div className="text-xs text-muted-foreground">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="text-xs text-muted-foreground">No pillars yet.</div>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r) => {
            const er = Number(r.avg_engagement_rate) || 0;
            const widthPct = (er / max) * 100;
            return (
              <li key={r.pillar_id} className="text-sm">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                    <span className="truncate">{r.name}</span>
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {(er * 100).toFixed(2)}%
                    <span className="ml-2 opacity-70">· {r.post_count} post{r.post_count === 1 ? "" : "s"}</span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full" style={{ width: `${widthPct}%`, background: r.color }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOURS = [6, 9, 12, 15, 18, 21]; // representative slots

function BestTimesCard({
  rows,
  loading,
}: {
  rows: Array<{ weekday: number; hour: number; post_count: number; avg_engagement_rate: number }>;
  loading: boolean;
}) {
  const max = useMemo(
    () => Math.max(0.0001, ...rows.map((r) => Number(r.avg_engagement_rate) || 0)),
    [rows],
  );

  const lookup = useMemo(() => {
    const m = new Map<string, { count: number; er: number }>();
    for (const r of rows) {
      // Bucket the hour to the nearest representative slot
      const bucket = HOURS.reduce((prev, h) => (Math.abs(h - r.hour) < Math.abs(prev - r.hour) ? h : prev), HOURS[0]);
      const key = `${r.weekday}:${bucket}`;
      const cur = m.get(key) ?? { count: 0, er: 0 };
      cur.count += r.post_count;
      cur.er = Math.max(cur.er, Number(r.avg_engagement_rate) || 0);
      m.set(key, cur);
    }
    return m;
  }, [rows]);

  return (
    <Card className="p-5">
      <h3 className="mb-1 text-sm font-semibold">Best posting times</h3>
      <p className="mb-4 text-xs text-muted-foreground">Engagement rate by weekday × hour (last 90d).</p>
      {loading ? (
        <div className="text-xs text-muted-foreground">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="text-xs text-muted-foreground">Not enough published posts yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-muted-foreground">
                <th className="w-10 px-1 py-1 text-left font-normal" />
                {HOURS.map((h) => (
                  <th key={h} className="px-1 py-1 text-center font-normal">
                    {h}:00
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAY_LABELS.map((label, dow) => (
                <tr key={dow}>
                  <td className="px-1 py-1 text-muted-foreground">{label}</td>
                  {HOURS.map((h) => {
                    const cell = lookup.get(`${dow}:${h}`);
                    const intensity = cell ? Math.min(1, (cell.er / max) * 1.2) : 0;
                    const opacity = cell ? 0.15 + intensity * 0.85 : 0.05;
                    return (
                      <td key={h} className="px-0.5 py-0.5">
                        <div
                          className="h-7 rounded"
                          title={
                            cell
                              ? `${(cell.er * 100).toFixed(2)}% · ${cell.count} post${cell.count === 1 ? "" : "s"}`
                              : "no posts"
                          }
                          style={{
                            background: cell ? `hsl(var(--primary) / ${opacity})` : "hsl(var(--muted))",
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function TopPostsCard({
  rows,
  loading,
  className,
}: {
  rows: Array<{
    post_id: string;
    caption: string;
    scheduled_at: string;
    total_impressions: number;
    total_engagements: number;
    avg_engagement_rate: number;
    is_evergreen: boolean;
  }>;
  loading: boolean;
  className?: string;
}) {
  return (
    <Card className={`p-5 ${className ?? ""}`}>
      <h3 className="mb-1 text-sm font-semibold">Top posts</h3>
      <p className="mb-4 text-xs text-muted-foreground">Sorted by average engagement rate.</p>
      {loading ? (
        <div className="text-xs text-muted-foreground">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="text-xs text-muted-foreground">No published posts in this window.</div>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.post_id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="line-clamp-2 text-sm">{r.caption || <span className="text-muted-foreground italic">(empty caption)</span>}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <span>{new Date(r.scheduled_at).toLocaleDateString()}</span>
                  <span>· {fmt(r.total_impressions)} impr</span>
                  <span>· {fmt(r.total_engagements)} eng</span>
                  {r.is_evergreen && (
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                      <Leaf className="mr-0.5 h-2.5 w-2.5" /> evergreen
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tabular-nums">
                  {(Number(r.avg_engagement_rate) * 100).toFixed(2)}%
                </span>
                <Link
                  to="/app/composer"
                  className="text-muted-foreground hover:text-foreground"
                  title="Open composer"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function SuggestionsCards({
  suggestions,
  workspaceId,
  onChange,
  className,
}: {
  suggestions: Awaited<ReturnType<typeof loadEvergreenSuggestions>>;
  workspaceId: string | undefined;
  onChange: () => void;
  className?: string;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const handlePromote = async (postId: string) => {
    if (!workspaceId) return;
    setBusyId(postId);
    const r = await promotePostToEvergreen({ data: { workspaceId, postId } });
    setBusyId(null);
    if (!r.ok) toast.error(r.error);
    else {
      toast.success("Added to evergreen library");
      onChange();
    }
  };

  const handleRetire = async (itemId: string) => {
    setBusyId(itemId);
    const r = await retireEvergreenItem({ data: { itemId } });
    setBusyId(null);
    if (!r.ok) toast.error(r.error);
    else {
      toast.success("Retired");
      onChange();
    }
  };

  return (
    <div className={`grid gap-4 lg:grid-cols-2 ${className ?? ""}`}>
      <Card className="p-5">
        <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
          <TrendingUp className="h-3.5 w-3.5 text-success" /> Promote to evergreen
        </h3>
        <p className="mb-4 text-xs text-muted-foreground">Top performers not yet in your library.</p>
        {suggestions.promote.length === 0 ? (
          <div className="text-xs text-muted-foreground">No suggestions right now.</div>
        ) : (
          <ul className="space-y-2.5">
            {suggestions.promote.map((p) => (
              <li key={p.post_id} className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="line-clamp-2">{p.caption}</p>
                  <div className="text-[11px] text-muted-foreground">
                    {(Number(p.avg_engagement_rate) * 100).toFixed(2)}% · {fmt(p.total_impressions)} impr
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === p.post_id}
                  onClick={() => handlePromote(p.post_id)}
                >
                  <ArrowDownToLine className="mr-1 h-3 w-3" /> Add
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
          <TrendingDown className="h-3.5 w-3.5 text-warning" /> Retire suggestions
        </h3>
        <p className="mb-4 text-xs text-muted-foreground">Library items with low engagement after multiple uses.</p>
        {suggestions.retire.length === 0 ? (
          <div className="text-xs text-muted-foreground">Library looking healthy.</div>
        ) : (
          <ul className="space-y-2.5">
            {suggestions.retire.map((p) => (
              <li key={p.item_id} className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="line-clamp-2">{p.caption}</p>
                  <div className="text-[11px] text-muted-foreground">
                    {(Number(p.avg_engagement_rate) * 100).toFixed(2)}% · used {p.use_count}×
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === p.item_id}
                  onClick={() => handleRetire(p.item_id)}
                >
                  Retire
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}
