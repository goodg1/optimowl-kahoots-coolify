import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import type { GraphPillar, GraphPost, GraphTag } from "@/server/graph.functions";

export type SelectedNode =
  | { kind: "pillar"; pillar: GraphPillar; postCount: number }
  | { kind: "post"; post: GraphPost; pillars: GraphPillar[]; tags: string[] }
  | { kind: "tag"; tag: GraphTag; posts: GraphPost[] }
  | null;

const STATUS_COLOR: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  scheduled: "bg-primary/15 text-primary",
  pending_approval: "bg-warning/15 text-warning-foreground",
  publishing: "bg-accent text-accent-foreground",
  published: "bg-success/15 text-success-foreground",
  failed: "bg-destructive/15 text-destructive",
};

export function NodeDrawer({ node, onClose }: { node: SelectedNode; onClose: () => void }) {
  return (
    <Sheet open={!!node} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-[380px] sm:max-w-[380px]">
        {node?.kind === "pillar" && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ background: node.pillar.color }} />
                {node.pillar.name}
              </SheetTitle>
              <SheetDescription>{node.pillar.description ?? "No description."}</SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Posts in window</span>
                <span className="font-medium">{node.postCount}</span>
              </div>
            </div>
          </>
        )}

        {node?.kind === "post" && (
          <>
            <SheetHeader>
              <SheetTitle>Post</SheetTitle>
              <SheetDescription>
                <span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-xs ${STATUS_COLOR[node.post.status] ?? "bg-muted"}`}>
                  {node.post.status}
                </span>
                {node.post.platforms.join(" · ")}
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-3">
              <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">{node.post.caption || "(no caption)"}</p>
              {node.pillars.length > 0 && (
                <div>
                  <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">Pillars</div>
                  <div className="flex flex-wrap gap-1.5">
                    {node.pillars.map((p) => (
                      <span key={p.id} className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs">
                        <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                        {p.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {node.tags.length > 0 && (
                <div>
                  <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">Tags</div>
                  <div className="flex flex-wrap gap-1.5">
                    {node.tags.map((t) => (
                      <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-xs">#{t}</span>
                    ))}
                  </div>
                </div>
              )}
              <div className="pt-2">
                <Button asChild variant="outline" size="sm" onClick={onClose}>
                  <Link to="/app/queue">Open in queue</Link>
                </Button>
              </div>
            </div>
          </>
        )}

        {node?.kind === "tag" && (
          <>
            <SheetHeader>
              <SheetTitle>#{node.tag.tag}</SheetTitle>
              <SheetDescription>{node.tag.count} post{node.tag.count === 1 ? "" : "s"} use this tag.</SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-2">
              {node.posts.slice(0, 12).map((p) => (
                <div key={p.id} className="rounded-md border border-border p-2 text-xs">
                  <div className="line-clamp-2">{p.caption || "(no caption)"}</div>
                  <div className="mt-1 text-muted-foreground">{p.status} · {p.platforms.join(", ")}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
