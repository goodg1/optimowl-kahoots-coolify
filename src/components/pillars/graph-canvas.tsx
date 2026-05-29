import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphPillar, GraphPost, GraphTag, GraphEdge } from "@/server/graph.functions";

const STATUS_COLOR: Record<string, string> = {
  draft: "#9ca3af",
  scheduled: "#3b82f6",
  pending_approval: "#f59e0b",
  publishing: "#8b5cf6",
  published: "#10b981",
  failed: "#ef4444",
};

export type GroupBy = "pillar" | "platform" | "status";

export interface GraphNode {
  id: string;
  label: string;
  kind: "pillar" | "post" | "tag";
  color: string;
  size: number;
  ref: any;
}

export function GraphCanvas({
  pillars,
  posts,
  tags,
  edges,
  groupBy,
  search,
  minConnections,
  onSelect,
}: {
  pillars: GraphPillar[];
  posts: GraphPost[];
  tags: GraphTag[];
  edges: GraphEdge[];
  groupBy: GroupBy;
  search: string;
  minConnections: number;
  onSelect: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<any>(null);
  const [Comp, setComp] = useState<any>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });

  useEffect(() => {
    let mounted = true;
    import("react-force-graph-2d").then((m) => {
      if (mounted) setComp(() => m.default);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const obs = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setSize({ w: Math.max(300, r.width), h: Math.max(300, r.height) });
    });
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  const data = useMemo(() => {
    const pillarById = new Map(pillars.map((p) => [p.id, p] as const));

    const platformByPost = new Map<string, string>();
    for (const p of posts) platformByPost.set(p.id, p.platforms[0] ?? "none");
    const pillarByPost = new Map<string, string>();
    for (const e of edges) {
      if (e.kind === "pillar-post") {
        const postId = e.target.replace("post:", "");
        const pillarId = e.source.replace("pillar:", "");
        if (!pillarByPost.has(postId)) pillarByPost.set(postId, pillarId);
      }
    }
    const PALETTE = ["#6366f1", "#ec4899", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ef4444", "#14b8a6"];
    const colorForKey = (k: string) => {
      let h = 0;
      for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      return PALETTE[h % PALETTE.length];
    };

    const postColor = (p: GraphPost): string => {
      if (groupBy === "status") return STATUS_COLOR[p.status] ?? "#9ca3af";
      if (groupBy === "platform") return colorForKey(platformByPost.get(p.id) ?? "none");
      const pid = pillarByPost.get(p.id);
      if (pid) return pillarById.get(pid)?.color ?? "#9ca3af";
      return "#cbd5e1";
    };

    const nodes: GraphNode[] = [
      ...pillars.map((p) => ({
        id: `pillar:${p.id}`,
        label: p.name,
        kind: "pillar" as const,
        color: p.color,
        size: 12,
        ref: p,
      })),
      ...posts.map((p) => ({
        id: `post:${p.id}`,
        label: (p.caption || "post").slice(0, 32),
        kind: "post" as const,
        color: postColor(p),
        size: 4,
        ref: p,
      })),
      ...tags.map((t) => ({
        id: `tag:${t.tag}`,
        label: `#${t.tag}`,
        kind: "tag" as const,
        color: "#94a3b8",
        size: Math.min(10, 5 + Math.log2(1 + t.count)),
        ref: t,
      })),
    ];

    // Compute degree for min-connections filter
    const degree = new Map<string, number>();
    for (const e of edges) {
      degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
      degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
    }
    const visible = new Set(
      nodes.filter((n) => (degree.get(n.id) ?? 0) >= minConnections || n.kind === "pillar").map((n) => n.id),
    );

    const filteredNodes = nodes.filter((n) => visible.has(n.id));
    const filteredLinks = edges
      .filter((e) => visible.has(e.source) && visible.has(e.target))
      .map((e) => ({ source: e.source, target: e.target, kind: e.kind }));

    return { nodes: filteredNodes, links: filteredLinks };
  }, [pillars, posts, tags, edges, groupBy, minConnections]);

  const matched = useMemo(() => {
    if (!search.trim()) return null;
    const q = search.toLowerCase();
    const ids = new Set<string>();
    for (const n of data.nodes) if (n.label.toLowerCase().includes(q)) ids.add(n.id);
    // also include neighbors
    const neighbors = new Set<string>(ids);
    for (const l of data.links as any[]) {
      const s = typeof l.source === "object" ? l.source.id : l.source;
      const t = typeof l.target === "object" ? l.target.id : l.target;
      if (ids.has(s)) neighbors.add(t);
      if (ids.has(t)) neighbors.add(s);
    }
    return neighbors;
  }, [data, search]);

  if (!Comp) {
    return (
      <div ref={containerRef} className="grid h-full w-full place-items-center text-sm text-muted-foreground">
        Loading graph…
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <Comp
        ref={fgRef}
        width={size.w}
        height={size.h}
        graphData={data}
        backgroundColor="transparent"
        nodeId="id"
        nodeLabel={(n: GraphNode) => `${n.kind}: ${n.label}`}
        linkColor={() => "rgba(120,120,140,0.25)"}
        linkWidth={(l: any) => (l.kind === "pillar-post" ? 1.2 : 0.6)}
        cooldownTicks={120}
        d3VelocityDecay={0.3}
        onNodeClick={(n: GraphNode) => onSelect(n.id)}
        nodeCanvasObject={(node: GraphNode & { x?: number; y?: number }, ctx: CanvasRenderingContext2D, globalScale: number) => {
          const dim = matched && !matched.has(node.id) ? 0.15 : 1;
          ctx.globalAlpha = dim;
          ctx.beginPath();
          ctx.arc(node.x ?? 0, node.y ?? 0, node.size, 0, 2 * Math.PI, false);
          ctx.fillStyle = node.color;
          ctx.fill();
          if (node.kind === "pillar") {
            ctx.lineWidth = 2 / globalScale;
            ctx.strokeStyle = "rgba(0,0,0,0.4)";
            ctx.stroke();
          }
          const showLabel = node.kind === "pillar" || (node.kind === "tag" && globalScale > 1.3) || (node.kind === "post" && globalScale > 2.4);
          if (showLabel) {
            const fontSize = node.kind === "pillar" ? 12 / globalScale : 9 / globalScale;
            ctx.font = `${node.kind === "pillar" ? "600" : "400"} ${fontSize}px Inter, sans-serif`;
            ctx.fillStyle = "currentColor";
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText(node.label, node.x ?? 0, (node.y ?? 0) + node.size + 2);
          }
          ctx.globalAlpha = 1;
        }}
      />
    </div>
  );
}

