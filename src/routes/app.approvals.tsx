import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, MessageCircle, XCircle, Clock, User } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow, format } from "date-fns";
import { CommentThread } from "@/components/comment-thread";
import { PLATFORMS, type Platform } from "@/lib/platforms";
import { CardListSkeleton } from "@/components/loading-skeletons";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/app/approvals")({
  head: () => ({ meta: [{ title: "Approvals — OptimOwl KaHoots" }] }),
  component: ApprovalsPage,
});

interface PendingPost {
  id: string;
  base_caption: string;
  scheduled_at: string | null;
  author_id: string;
  reviewer_id: string | null;
  created_at: string;
  author: { display_name: string | null; email: string | null } | null;
  reviewer: { display_name: string | null; email: string | null } | null;
  post_targets: { platform: Platform; caption: string }[];
}

interface ApprovalRow {
  id: string;
  action: "approved" | "changes_requested" | "rejected";
  comment: string | null;
  created_at: string;
  reviewer: { display_name: string | null; email: string | null } | null;
}

function ApprovalsPage() {
  const { current } = useWorkspace();
  const { user } = useAuth();
  const [rows, setRows] = useState<PendingPost[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<ApprovalRow[]>([]);
  const [decisionNote, setDecisionNote] = useState("");
  const [filter, setFilter] = useState<"all" | "mine">("mine");
  const [loading, setLoading] = useState(true);

  const canApprove = current?.role === "owner" || current?.role === "admin" || current?.role === "approver";

  const load = async () => {
    if (!current) return;
    setLoading(true);
    let query = supabase
      .from("posts")
      .select(
        "id, base_caption, scheduled_at, author_id, reviewer_id, created_at, author:author_id(display_name, email), reviewer:reviewer_id(display_name, email), post_targets(platform, caption)"
      )
      .eq("workspace_id", current.id)
      .eq("status", "pending_approval")
      .order("created_at", { ascending: false });

    if (filter === "mine" && user) {
      query = query.or(`reviewer_id.eq.${user.id},reviewer_id.is.null`);
    }

    const { data } = await query;
    const list = (data ?? []) as any as PendingPost[];
    setRows(list);
    if (list.length > 0 && !list.find((p) => p.id === selected)) {
      setSelected(list[0].id);
    } else if (list.length === 0) {
      setSelected(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    if (!current) return;
    const ch = supabase
      .channel(`approvals-${current.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "posts", filter: `workspace_id=eq.${current.id}` },
        () => load(),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, filter]);

  // Load history for selected post
  useEffect(() => {
    if (!selected) { setHistory([]); return; }
    supabase
      .from("approvals")
      .select("id, action, comment, created_at, reviewer:reviewer_id(display_name, email)")
      .eq("post_id", selected)
      .order("created_at", { ascending: false })
      .then(({ data }) => setHistory((data ?? []) as any));
    setDecisionNote("");
  }, [selected]);

  const act = async (action: "approved" | "changes_requested" | "rejected") => {
    if (!current || !user || !selected) return;
    const post = rows.find((p) => p.id === selected);
    if (!post) return;

    const { error: aErr } = await supabase.from("approvals").insert({
      post_id: post.id,
      workspace_id: current.id,
      reviewer_id: user.id,
      action,
      comment: decisionNote.trim() || null,
    });
    if (aErr) { toast.error(aErr.message); return; }

    const newStatus =
      action === "approved"
        ? post.scheduled_at
          ? "scheduled"
          : "draft"
        : "draft";

    const { error: pErr } = await supabase
      .from("posts")
      .update({ status: newStatus })
      .eq("id", post.id);
    if (pErr) { toast.error(pErr.message); return; }

    toast.success(
      action === "approved"
        ? "Approved"
        : action === "changes_requested"
        ? "Changes requested"
        : "Rejected"
    );
    setDecisionNote("");
    load();
  };

  const current_post = rows.find((p) => p.id === selected) ?? null;

  return (
    <div className="grid h-screen grid-rows-[auto_1fr] overflow-hidden">
      <header className="flex items-center justify-between border-b border-border bg-card px-6 py-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Approvals</h1>
          <p className="text-xs text-muted-foreground">Review posts before they ship.</p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border bg-background p-0.5">
          <button
            onClick={() => setFilter("mine")}
            className={`rounded px-3 py-1 text-xs ${filter === "mine" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            For me ({rows.length > 0 && filter === "mine" ? rows.length : ""})
          </button>
          <button
            onClick={() => setFilter("all")}
            className={`rounded px-3 py-1 text-xs ${filter === "all" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            All
          </button>
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[320px_1fr]">
        {/* Queue list */}
        <aside className="min-h-0 overflow-y-auto border-r border-border bg-secondary/30 p-3">
          {loading ? (
            <div className="p-2"><CardListSkeleton rows={3} /></div>
          ) : rows.length === 0 ? (
            <EmptyState
              compact
              icon={<CheckCircle2 className="h-5 w-5" />}
              title="Inbox zero"
              description="Nothing awaiting approval right now."
            />
          ) : (
            <div className="space-y-1.5">
              {rows.map((p) => {
                const active = p.id === selected;
                const authorName = p.author?.display_name ?? p.author?.email ?? "Member";
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelected(p.id)}
                    className={`w-full rounded-md border p-3 text-left text-sm transition ${
                      active
                        ? "border-primary bg-card shadow-sm"
                        : "border-border bg-card/60 hover:bg-card"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium">{authorName}</span>
                      {p.reviewer_id === user?.id && (
                        <Badge variant="secondary" className="text-[10px]">For you</Badge>
                      )}
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{p.base_caption}</p>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {p.scheduled_at
                        ? `Schedule ${format(new Date(p.scheduled_at), "MMM d, HH:mm")}`
                        : `Submitted ${formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Detail */}
        <section className="min-h-0 overflow-y-auto p-6">
          {!current_post ? (
            <div className="grid h-full place-items-center text-sm text-muted-foreground">
              Select a post to review.
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {/* Meta */}
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" />
                  Author: <span className="font-medium text-foreground">{current_post.author?.display_name ?? current_post.author?.email ?? "—"}</span>
                </div>
                <div>•</div>
                <div>
                  Reviewer:{" "}
                  <span className="font-medium text-foreground">
                    {current_post.reviewer?.display_name ?? current_post.reviewer?.email ?? "Anyone with permission"}
                  </span>
                </div>
                {current_post.scheduled_at && (
                  <>
                    <div>•</div>
                    <div>Scheduled {format(new Date(current_post.scheduled_at), "PP HH:mm")}</div>
                  </>
                )}
              </div>

              {/* Base caption */}
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Base caption
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{current_post.base_caption}</p>
              </div>

              {/* Per-platform diffs */}
              {current_post.post_targets.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Per platform
                  </div>
                  {current_post.post_targets.map((t) => {
                    const p = PLATFORMS[t.platform];
                    const overridden = t.caption !== current_post.base_caption;
                    return (
                      <div key={t.platform} className="rounded-lg border border-border bg-card p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className="grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold text-white"
                              style={{ background: p?.colorVar }}
                            >
                              {p?.shortLabel}
                            </span>
                            <span className="text-sm font-medium">{p?.name ?? t.platform}</span>
                            {overridden && <Badge variant="secondary" className="text-[10px]">Custom</Badge>}
                          </div>
                          <span className="text-[10px] text-muted-foreground">
                            {t.caption.length}/{p?.charLimit ?? "—"}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                          {t.caption || <em>Uses base caption.</em>}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* History */}
              {history.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Review history
                  </div>
                  {history.map((h) => (
                    <div key={h.id} className="flex items-start gap-2 rounded-md border border-border bg-card p-2.5 text-xs">
                      {h.action === "approved" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-success" />
                      ) : h.action === "changes_requested" ? (
                        <MessageCircle className="mt-0.5 h-3.5 w-3.5 text-warning" />
                      ) : (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 text-destructive" />
                      )}
                      <div className="flex-1">
                        <div className="font-medium">
                          {h.reviewer?.display_name ?? h.reviewer?.email ?? "Reviewer"}{" "}
                          <span className="font-normal text-muted-foreground">
                            {h.action.replace("_", " ")} • {formatDistanceToNow(new Date(h.created_at), { addSuffix: true })}
                          </span>
                        </div>
                        {h.comment && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{h.comment}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Decision */}
              {canApprove ? (
                <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Your decision
                  </div>
                  <Textarea
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Optional note for the author…"
                    className="min-h-[70px] resize-none text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => act("approved")}>
                      <CheckCircle2 className="mr-1.5 h-4 w-4" /> Approve
                    </Button>
                    <Button variant="outline" onClick={() => act("changes_requested")}>
                      <MessageCircle className="mr-1.5 h-4 w-4" /> Request changes
                    </Button>
                    <Button variant="ghost" onClick={() => act("rejected")} className="text-destructive hover:text-destructive">
                      <XCircle className="mr-1.5 h-4 w-4" /> Reject
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                  You don't have approver permissions in this workspace. You can still discuss in the comments below.
                </div>
              )}

              {/* Comments */}
              <div className="space-y-2">
                <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Discussion
                </div>
                <CommentThread workspaceId={current!.id} postId={current_post.id} />
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
