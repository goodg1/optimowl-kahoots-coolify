import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { PLATFORMS, type Platform } from "@/lib/platforms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Copy, Download, ExternalLink, Trash2, CheckCircle2, CalendarClock, Leaf, ListChecks, PenSquare, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { downloadPostMediaZip } from "@/lib/media";
import { saveFromPost } from "@/server/evergreen.functions";
import { EmptyState } from "@/components/empty-state";
import { CardListSkeleton } from "@/components/loading-skeletons";

export const Route = createFileRoute("/app/queue")({
  head: () => ({ meta: [{ title: "Queue — OptimOwl KaHoots" }] }),
  component: QueuePage,
});

interface PostRow {
  id: string;
  base_caption: string;
  status: string;
  scheduled_at: string | null;
  created_at: string;
  post_targets: { platform: Platform; status: string; caption: string; remote_url: string | null }[];
  post_media?: { id: string }[];
}

const STATUS_FILTERS = ["all", "draft", "scheduled", "needs_manual", "published", "failed"] as const;
type Filter = (typeof STATUS_FILTERS)[number];

function QueuePage() {
  const { current } = useWorkspace();
  const [rows, setRows] = useState<PostRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDate, setBulkDate] = useState("");
  const [rescheduleOpen, setRescheduleOpen] = useState(false);

  const load = async () => {
    if (!current) return;
    setLoading(true);
    const { data } = await supabase
      .from("posts")
      .select("id, base_caption, status, scheduled_at, created_at, post_targets(platform, status, caption, remote_url), post_media(id)")
      .eq("workspace_id", current.id)
      .order("created_at", { ascending: false })
      .limit(200);
    setRows((data ?? []) as any);
    setSelected(new Set());
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [current?.id]);

  const filtered = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );

  const toggleAll = (checked: boolean) => {
    setSelected(checked ? new Set(filtered.map((r) => r.id)) : new Set());
  };
  const toggleOne = (id: string, checked: boolean) => {
    setSelected((s) => {
      const next = new Set(s);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  };

  const remove = async (id: string) => {
    await supabase.from("posts").delete().eq("id", id);
    toast.success("Deleted");
    load();
  };

  const bulkDelete = async () => {
    if (selected.size === 0) return;
    if (!confirm(`Delete ${selected.size} post(s)? This can't be undone.`)) return;
    const { error } = await supabase.from("posts").delete().in("id", Array.from(selected));
    if (error) toast.error(error.message);
    else { toast.success(`${selected.size} deleted`); load(); }
  };

  const bulkMarkPosted = async () => {
    if (selected.size === 0) return;
    const ids = Array.from(selected);
    const nowIso = new Date().toISOString();
    await supabase.from("post_targets").update({ status: "published", published_at: nowIso }).in("post_id", ids).eq("status", "needs_manual");
    await supabase.from("posts").update({ status: "published" }).in("id", ids);
    toast.success(`${ids.length} marked as posted`);
    load();
  };

  const bulkReschedule = async () => {
    if (selected.size === 0 || !bulkDate) return;
    const ids = Array.from(selected);
    const iso = new Date(bulkDate).toISOString();
    const { error } = await supabase
      .from("posts")
      .update({ scheduled_at: iso, status: "scheduled" })
      .in("id", ids);
    if (error) toast.error(error.message);
    else {
      toast.success(`${ids.length} rescheduled`);
      setRescheduleOpen(false);
      setBulkDate("");
      load();
    }
  };

  const markTargetPosted = async (postId: string, platform: Platform) => {
    await supabase
      .from("post_targets")
      .update({ status: "published", published_at: new Date().toISOString() })
      .eq("post_id", postId)
      .eq("platform", platform);
    // If all targets now published, roll up post status
    const { data: rem } = await supabase
      .from("post_targets")
      .select("status")
      .eq("post_id", postId);
    if ((rem ?? []).every((r) => r.status === "published")) {
      await supabase.from("posts").update({ status: "published" }).eq("id", postId);
    }
    toast.success("Marked as posted");
    load();
  };

  const allChecked = filtered.length > 0 && filtered.every((r) => selected.has(r.id));

  return (
    <div className="p-4 md:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Queue</h1>
          <p className="text-xs text-muted-foreground">
            Drafts, scheduled, published, and posts needing manual action.
          </p>
        </div>
        <Button asChild><Link to="/app/composer">New post</Link></Button>
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((f) => {
          const count = f === "all" ? rows.length : rows.filter((r) => r.status === f).length;
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                filter === f
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:bg-secondary"
              }`}
            >
              <span className="capitalize">{f.replace("_", " ")}</span>
              <span className="ml-1.5 opacity-60">{count}</span>
            </button>
          );
        })}
      </div>

      {selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-secondary/40 p-2 px-3 text-sm">
          <span className="font-medium">{selected.size} selected</span>
          <div className="ml-auto flex gap-1.5">
            <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <CalendarClock className="mr-1.5 h-3.5 w-3.5" /> Reschedule
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Reschedule {selected.size} post(s)</DialogTitle>
                </DialogHeader>
                <Input type="datetime-local" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} />
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setRescheduleOpen(false)}>Cancel</Button>
                  <Button onClick={bulkReschedule} disabled={!bulkDate}>Reschedule</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button variant="outline" size="sm" onClick={bulkMarkPosted}>
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Mark posted
            </Button>
            <Button variant="destructive" size="sm" onClick={bulkDelete}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <CardListSkeleton rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="h-5 w-5" />}
          title="Nothing in this view yet"
          description="Draft something in the composer, or have the AI plan a whole month for you."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild size="sm">
                <Link to="/app/composer">
                  <PenSquare className="h-4 w-4" /> New post
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/app/calendar/generate">
                  <Sparkles className="h-4 w-4" /> Plan a month
                </Link>
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <label className="mb-2 ml-1 flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox checked={allChecked} onCheckedChange={(v) => toggleAll(Boolean(v))} />
            Select all
          </label>
          <div className="space-y-3">
            {filtered.map((p) => (
              <div key={p.id} className="rounded-xl border border-border bg-card p-4 shadow-elegant">
                <div className="flex items-start gap-3">
                  <Checkbox
                    className="mt-1"
                    checked={selected.has(p.id)}
                    onCheckedChange={(v) => toggleOne(p.id, Boolean(v))}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <StatusBadge status={p.status} />
                      {p.scheduled_at && (
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(p.scheduled_at), "MMM d, yyyy 'at' h:mm a")}
                        </span>
                      )}
                      {(p.post_media?.length ?? 0) > 0 && (
                        <button
                          onClick={() =>
                            downloadPostMediaZip(p.id, p.base_caption.slice(0, 30)).catch((e) => toast.error(e.message))
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
                          title="Download media as ZIP"
                        >
                          <Download className="h-3 w-3" /> {p.post_media!.length} media
                        </button>
                      )}
                    </div>
                    <p className="line-clamp-3 whitespace-pre-wrap text-sm">
                      {p.base_caption || <em className="text-muted-foreground">(no caption)</em>}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p.post_targets?.map((t) => (
                        <div
                          key={t.platform}
                          className="flex items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 py-1 text-xs"
                        >
                          <span
                            className="grid h-3.5 w-3.5 place-items-center rounded-full text-[8px] font-bold text-white"
                            style={{ background: PLATFORMS[t.platform].colorVar }}
                          >
                            {PLATFORMS[t.platform].shortLabel}
                          </span>
                          <span className="capitalize text-muted-foreground">
                            {t.status.replace("_", " ")}
                          </span>
                          {t.status === "needs_manual" && (
                            <>
                              <button
                                title="Copy caption"
                                onClick={() => {
                                  navigator.clipboard.writeText(t.caption);
                                  toast.success("Copied");
                                }}
                                className="ml-1 text-muted-foreground hover:text-foreground"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              {PLATFORMS[t.platform].composeIntentUrl(t.caption) && (
                                <a
                                  href={PLATFORMS[t.platform].composeIntentUrl(t.caption)!}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-muted-foreground hover:text-foreground"
                                  title="Open platform"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                              <button
                                title="Mark as posted"
                                onClick={() => markTargetPosted(p.id, t.platform)}
                                className="text-muted-foreground hover:text-success"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Save to evergreen library"
                      onClick={async () => {
                        if (!current) return;
                        const r = await saveFromPost({ data: { workspaceId: current.id, postId: p.id, cooldownDays: 60 } });
                        if (!r.ok) toast.error(r.error);
                        else toast.success("Saved to evergreen");
                      }}
                    >
                      <Leaf className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(p.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    draft: "bg-secondary text-secondary-foreground",
    pending_approval: "bg-warning/20 text-warning-foreground",
    scheduled: "bg-primary/15 text-primary",
    publishing: "bg-primary/15 text-primary",
    published: "bg-success/15 text-success",
    failed: "bg-destructive/15 text-destructive",
    needs_manual: "bg-warning/20 text-foreground",
  };
  return (
    <Badge variant="outline" className={`capitalize ${map[status] ?? ""}`}>
      {status.replace("_", " ")}
    </Badge>
  );
}
