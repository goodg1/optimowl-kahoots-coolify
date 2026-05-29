import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/lib/workspace";
import { useServerFn } from "@tanstack/react-start";
import { loadGraphData, type GraphPillar, type GraphPost, type GraphTag, type GraphEdge } from "@/server/graph.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { GraphCanvas, type GroupBy } from "@/components/pillars/graph-canvas";
import { NodeDrawer, type SelectedNode } from "@/components/pillars/node-drawer";
import { Search, Loader2 } from "lucide-react";

export const Route = createFileRoute("/app/pillars/graph")({
  head: () => ({ meta: [{ title: "Knowledge graph — OptimOwl KaHoots" }] }),
  component: GraphPage,
});

const RANGES: { label: string; days: number }[] = [
  { label: "7d", days: 7 },
  { label: "30d", days: 30 },
  { label: "90d", days: 90 },
  { label: "1y", days: 365 },
];

function GraphPage() {
  const { current } = useWorkspace();
  const loadFn = useServerFn(loadGraphData);

  const [days, setDays] = useState(30);
  const [groupBy, setGroupBy] = useState<GroupBy>("pillar");
  const [search, setSearch] = useState("");
  const [minConnections, setMinConnections] = useState(0);
  const [loading, setLoading] = useState(true);

  const [pillars, setPillars] = useState<GraphPillar[]>([]);
  const [posts, setPosts] = useState<GraphPost[]>([]);
  const [tags, setTags] = useState<GraphTag[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [selected, setSelected] = useState<SelectedNode>(null);

  useEffect(() => {
    if (!current) return;
    setLoading(true);
    loadFn({ data: { workspaceId: current.id, days, limit: 400 } })
      .then((res) => {
        setPillars(res.pillars);
        setPosts(res.posts);
        setTags(res.tags);
        setEdges(res.edges);
      })
      .finally(() => setLoading(false));
  }, [current?.id, days, loadFn]);

  const totalNodes = pillars.length + posts.length + tags.length;
  const overflow = posts.length >= 400;

  // For drawer details
  const pillarById = useMemo(() => new Map(pillars.map((p) => [p.id, p] as const)), [pillars]);
  const postById = useMemo(() => new Map(posts.map((p) => [p.id, p] as const)), [posts]);

  const handleSelect = (id: string) => {
    if (id.startsWith("pillar:")) {
      const pid = id.slice("pillar:".length);
      const p = pillarById.get(pid);
      if (!p) return;
      const postCount = edges.filter((e) => e.kind === "pillar-post" && e.source === id).length;
      setSelected({ kind: "pillar", pillar: p, postCount });
    } else if (id.startsWith("post:")) {
      const pid = id.slice("post:".length);
      const post = postById.get(pid);
      if (!post) return;
      const linkedPillars = edges
        .filter((e) => e.kind === "pillar-post" && e.target === id)
        .map((e) => pillarById.get(e.source.replace("pillar:", "")))
        .filter(Boolean) as GraphPillar[];
      const linkedTags = edges
        .filter((e) => e.kind === "post-tag" && e.source === id)
        .map((e) => e.target.replace("tag:", ""));
      setSelected({ kind: "post", post, pillars: linkedPillars, tags: linkedTags });
    } else if (id.startsWith("tag:")) {
      const tag = id.slice("tag:".length);
      const t = tags.find((x) => x.tag === tag);
      if (!t) return;
      const linkedPostIds = edges
        .filter((e) => e.kind === "post-tag" && e.target === id)
        .map((e) => e.source.replace("post:", ""));
      const linkedPosts = linkedPostIds.map((pid) => postById.get(pid)).filter(Boolean) as GraphPost[];
      setSelected({ kind: "tag", tag: t, posts: linkedPosts });
    }
  };

  return (
    <div className="grid h-full grid-rows-[auto_1fr]">
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-6 py-3">
        <div className="flex items-center gap-1 rounded-md border border-border p-1 text-xs">
          {RANGES.map((r) => (
            <button
              key={r.days}
              onClick={() => setDays(r.days)}
              className={`rounded px-2 py-1 ${days === r.days ? "bg-foreground text-background" : "text-muted-foreground"}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border p-1 text-xs">
          <span className="px-1 text-muted-foreground">Color by</span>
          {(["pillar", "platform", "status"] as GroupBy[]).map((g) => (
            <button
              key={g}
              onClick={() => setGroupBy(g)}
              className={`rounded px-2 py-1 capitalize ${groupBy === g ? "bg-foreground text-background" : "text-muted-foreground"}`}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Min connections</span>
          <div className="w-32">
            <Slider min={0} max={5} step={1} value={[minConnections]} onValueChange={(v) => setMinConnections(v[0])} />
          </div>
          <span className="tabular-nums">{minConnections}</span>
        </div>
        <div className="relative ml-auto">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search nodes…"
            className="h-8 w-56 pl-7 text-xs"
          />
        </div>
        <span className="text-xs text-muted-foreground">{totalNodes} nodes</span>
      </div>

      <div className="relative min-h-0">
        {overflow && (
          <div className="absolute left-4 top-4 z-10 max-w-md rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-foreground">
            Showing the 400 most recent posts. Narrow the date range for the full picture.
          </div>
        )}
        {loading && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-background/60 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        {!loading && totalNodes === 0 ? (
          <div className="grid h-full place-items-center p-10">
            <Card className="max-w-md p-8 text-center">
              <h3 className="mb-1 font-semibold">Nothing to map yet</h3>
              <p className="text-sm text-muted-foreground">
                Create some pillars, then tag posts with pillars and tags in the composer.
                Convergence between themes will show up here.
              </p>
            </Card>
          </div>
        ) : (
          <div className="h-full w-full text-foreground">
            <GraphCanvas
              pillars={pillars}
              posts={posts}
              tags={tags}
              edges={edges}
              groupBy={groupBy}
              search={search}
              minConnections={minConnections}
              onSelect={handleSelect}
            />
          </div>
        )}
      </div>

      <NodeDrawer node={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
