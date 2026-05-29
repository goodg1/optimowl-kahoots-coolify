import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { PLATFORMS, type Platform } from "@/lib/platforms";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import {
  addMonths,
  addWeeks,
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  setHours,
  setMinutes,
} from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/app/calendar")({
  head: () => ({ meta: [{ title: "Calendar — OptimOwl KaHoots" }] }),
  component: CalendarPage,
});

interface PostLite {
  id: string;
  base_caption: string;
  scheduled_at: string;
  status: string;
  post_targets: { platform: Platform }[];
}

type View = "month" | "week";

function CalendarPage() {
  const { current } = useWorkspace();
  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState(new Date());
  const [posts, setPosts] = useState<PostLite[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);

  const range = useMemo(() => {
    if (view === "month") {
      return { start: startOfWeek(startOfMonth(anchor)), end: endOfWeek(endOfMonth(anchor)) };
    }
    return { start: startOfWeek(anchor), end: endOfWeek(anchor) };
  }, [anchor, view]);

  const load = async () => {
    if (!current) return;
    const { data } = await supabase
      .from("posts")
      .select("id, base_caption, scheduled_at, status, post_targets(platform)")
      .eq("workspace_id", current.id)
      .not("scheduled_at", "is", null)
      .gte("scheduled_at", range.start.toISOString())
      .lte("scheduled_at", range.end.toISOString());
    setPosts((data ?? []) as any);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, range.start.getTime(), range.end.getTime()]);

  const days = useMemo(() => eachDayOfInterval(range), [range]);

  const goPrev = () =>
    setAnchor(view === "month" ? addMonths(anchor, -1) : addWeeks(anchor, -1));
  const goNext = () =>
    setAnchor(view === "month" ? addMonths(anchor, 1) : addWeeks(anchor, 1));

  const onDropOnDay = async (day: Date) => {
    if (!dragId) return;
    const post = posts.find((p) => p.id === dragId);
    if (!post) return;
    const old = new Date(post.scheduled_at);
    // Preserve the original time of day; default to 9 AM if invalid.
    const next = setMinutes(setHours(day, old.getHours() || 9), old.getMinutes() || 0);
    setDragId(null);
    setPosts((ps) =>
      ps.map((p) => (p.id === dragId ? { ...p, scheduled_at: next.toISOString() } : p)),
    );
    const { error } = await supabase
      .from("posts")
      .update({ scheduled_at: next.toISOString() })
      .eq("id", dragId);
    if (error) {
      toast.error(error.message);
      load();
    } else {
      toast.success(`Moved to ${format(next, "MMM d, h:mm a")}`);
    }
  };

  const headerLabel =
    view === "month"
      ? format(anchor, "MMMM yyyy")
      : `${format(range.start, "MMM d")} – ${format(range.end, "MMM d, yyyy")}`;

  return (
    <div className="p-4 md:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Calendar</h1>
          <p className="text-xs text-muted-foreground">
            Scheduled and published posts. Drag a post onto another day to reschedule.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex rounded-md border border-border bg-card p-0.5">
            <button
              onClick={() => setView("month")}
              className={`rounded px-3 py-1 text-xs ${view === "month" ? "bg-secondary font-medium" : "text-muted-foreground"}`}
            >
              Month
            </button>
            <button
              onClick={() => setView("week")}
              className={`rounded px-3 py-1 text-xs ${view === "week" ? "bg-secondary font-medium" : "text-muted-foreground"}`}
            >
              Week
            </button>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={goPrev}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="w-44 text-center text-sm font-medium">{headerLabel}</div>
            <Button variant="ghost" size="icon" onClick={goNext}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setAnchor(new Date())}>
              Today
            </Button>
          </div>
          <Button asChild size="sm">
            <Link to="/app/calendar/generate">
              <Sparkles className="mr-1 h-3.5 w-3.5" />
              Generate
            </Link>
          </Button>
        </div>
      </header>

      {posts.length === 0 && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-dashed border-border bg-card p-6">
          <div>
            <h2 className="text-sm font-semibold">Empty calendar?</h2>
            <p className="text-xs text-muted-foreground">
              Let AI draft your first month based on your brand, pillars, and cadence.
            </p>
          </div>
          <Button asChild>
            <Link to="/app/calendar/generate">
              <Sparkles className="mr-1 h-3.5 w-3.5" />
              Draft my calendar
            </Link>
          </Button>
        </div>
      )}

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-border bg-border">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="bg-card p-2 text-center text-xs font-medium text-muted-foreground">
            {d}
          </div>
        ))}
        {days.map((d) => {
          const dayPosts = posts
            .filter((p) => isSameDay(new Date(p.scheduled_at), d))
            .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
          const isToday = isSameDay(d, new Date());
          const minHeight = view === "week" ? "min-h-[260px]" : "min-h-[110px]";
          return (
            <div
              key={d.toISOString()}
              onDragOver={(e) => {
                if (dragId) e.preventDefault();
              }}
              onDrop={() => onDropOnDay(d)}
              className={`${minHeight} relative bg-card p-2 transition ${
                view === "month" && !isSameMonth(d, anchor) ? "opacity-40" : ""
              } ${dragId ? "outline outline-1 outline-dashed outline-border hover:bg-secondary/50" : ""}`}
            >
              <div className={`mb-1 flex items-center gap-1.5 text-xs ${isToday ? "font-bold text-primary" : "font-medium"}`}>
                {format(d, "d")}
                {isToday && <span className="h-1 w-1 rounded-full bg-primary" />}
              </div>
              <div className="space-y-1">
                {dayPosts.map((p) => (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={() => setDragId(p.id)}
                    onDragEnd={() => setDragId(null)}
                    className={`cursor-grab rounded bg-secondary px-1.5 py-1 text-[11px] active:cursor-grabbing ${
                      dragId === p.id ? "opacity-50" : ""
                    }`}
                    title={p.base_caption}
                  >
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground">
                        {format(new Date(p.scheduled_at), "h:mma")}
                      </span>
                      <div className="ml-auto flex gap-0.5">
                        {p.post_targets?.slice(0, 3).map((t) => (
                          <span
                            key={t.platform}
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: PLATFORMS[t.platform].colorVar }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="truncate">{p.base_caption || "(no caption)"}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
