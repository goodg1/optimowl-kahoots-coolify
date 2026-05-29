import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Plus, Trash2, RefreshCcw, Leaf } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { PLATFORM_LIST, PLATFORMS, type Platform } from "@/lib/platforms";
import { upsertEvergreenItem, deleteEvergreenItem, autofillNow } from "@/server/evergreen.functions";
import { CardListSkeleton } from "@/components/loading-skeletons";

export const Route = createFileRoute("/app/evergreen")({
  head: () => ({ meta: [{ title: "Evergreen — OptimOwl KaHoots" }] }),
  component: EvergreenPage,
});

interface ItemRow {
  id: string;
  caption: string;
  hashtags: string | null;
  image_brief: string | null;
  platforms: Platform[];
  cooldown_days: number;
  status: "active" | "retired";
  use_count: number;
  last_used_at: string | null;
  pillar_id: string | null;
}
interface PillarRow { id: string; name: string; color: string; }

function EvergreenPage() {
  const { current } = useWorkspace();
  const [rows, setRows] = useState<ItemRow[]>([]);
  const [pillars, setPillars] = useState<PillarRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<ItemRow | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!current) return;
    setLoading(true);
    const [r, p] = await Promise.all([
      supabase
        .from("evergreen_items")
        .select("id, caption, hashtags, image_brief, platforms, cooldown_days, status, use_count, last_used_at, pillar_id")
        .eq("workspace_id", current.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("content_pillars")
        .select("id, name, color")
        .eq("workspace_id", current.id),
    ]);
    setRows((r.data ?? []) as any);
    setPillars((p.data ?? []) as any);
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [current?.id]);

  const remove = async (id: string) => {
    if (!confirm("Delete this evergreen item?")) return;
    const r = await deleteEvergreenItem({ data: { id } });
    if (!r.ok) toast.error(r.error);
    else { toast.success("Deleted"); load(); }
  };

  const toggleStatus = async (row: ItemRow) => {
    const next = row.status === "active" ? "retired" : "active";
    await supabase.from("evergreen_items").update({ status: next }).eq("id", row.id);
    load();
  };

  const runNow = async () => {
    if (!current) return;
    setBusy(true);
    const r = await autofillNow({ data: { workspaceId: current.id } });
    setBusy(false);
    if (!r.ok) return;
    if (r.created === 0) toast.info("Nothing to autofill — calendar is healthy or library is empty.");
    else toast.success(`Scheduled ${r.created} evergreen post${r.created === 1 ? "" : "s"}`);
    load();
  };

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Evergreen library</h1>
          <p className="text-xs text-muted-foreground">
            Timeless posts that can be auto-recycled into open slots. Cooldowns prevent reposting too soon.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={runNow} disabled={busy}>
            <RefreshCcw className={`mr-1.5 h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            Autofill now
          </Button>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(null)}><Plus className="mr-1.5 h-4 w-4" /> New evergreen</Button>
            </DialogTrigger>
            <ItemDialog
              open={open}
              editing={editing}
              pillars={pillars}
              workspaceId={current?.id ?? ""}
              onClose={(reload) => { setOpen(false); setEditing(null); if (reload) load(); }}
            />
          </Dialog>
        </div>
      </header>

      {loading ? (
        <CardListSkeleton rows={4} />
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <Leaf className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <h2 className="mb-1 text-sm font-medium">No evergreen items yet</h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Build a small library of timeless posts. Enable autofill in Settings to recycle them automatically.
          </p>
          <Button onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus className="mr-1.5 h-4 w-4" /> New evergreen
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((row) => {
            const pillar = pillars.find((p) => p.id === row.pillar_id);
            return (
              <div key={row.id} className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge variant={row.status === "active" ? "default" : "secondary"} className="capitalize">
                    {row.status}
                  </Badge>
                  {pillar && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]"
                      style={{ borderColor: pillar.color, color: pillar.color }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: pillar.color }} />
                      {pillar.name}
                    </span>
                  )}
                  <span className="text-[11px] text-muted-foreground">
                    used {row.use_count}× ·
                    {row.last_used_at ? ` last ${formatDistanceToNow(new Date(row.last_used_at))} ago` : " never used"}
                    {" · "}cooldown {row.cooldown_days}d
                  </span>
                </div>
                <p className="line-clamp-3 whitespace-pre-wrap text-sm">{row.caption}</p>
                {row.hashtags && (
                  <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{row.hashtags}</p>
                )}
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex gap-1">
                    {row.platforms.map((p) => (
                      <span
                        key={p}
                        className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-bold text-white"
                        style={{ background: PLATFORMS[p].colorVar }}
                        title={PLATFORMS[p].name}
                      >
                        {PLATFORMS[p].shortLabel}
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => toggleStatus(row)}>
                      {row.status === "active" ? "Retire" : "Restore"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(row); setOpen(true); }}>Edit</Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(row.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ItemDialog({
  open, editing, pillars, workspaceId, onClose,
}: {
  open: boolean;
  editing: ItemRow | null;
  pillars: PillarRow[];
  workspaceId: string;
  onClose: (reload: boolean) => void;
}) {
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [platforms, setPlatforms] = useState<Platform[]>(["linkedin"]);
  const [pillarId, setPillarId] = useState<string>("");
  const [cooldown, setCooldown] = useState(60);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setCaption(editing.caption);
      setHashtags(editing.hashtags ?? "");
      setPlatforms(editing.platforms);
      setPillarId(editing.pillar_id ?? "");
      setCooldown(editing.cooldown_days);
    } else {
      setCaption(""); setHashtags(""); setPlatforms(["linkedin"]); setPillarId(""); setCooldown(60);
    }
  }, [open, editing]);

  const togglePlatform = (p: Platform) => {
    setPlatforms((cur) => cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]);
  };

  const save = async () => {
    if (!caption.trim() || platforms.length === 0) {
      toast.error("Caption and at least one platform required");
      return;
    }
    setBusy(true);
    const r = await upsertEvergreenItem({
      data: {
        id: editing?.id,
        workspaceId,
        caption: caption.trim(),
        hashtags: hashtags.trim() || null,
        platforms,
        pillarId: pillarId || null,
        cooldownDays: cooldown,
        status: "active",
      },
    });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(editing ? "Updated" : "Saved");
    onClose(true);
  };

  return (
    <DialogContent className="max-w-xl">
      <DialogHeader>
        <DialogTitle>{editing ? "Edit evergreen item" : "New evergreen item"}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 py-2">
        <div>
          <Label className="text-xs">Caption</Label>
          <Textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={5} />
        </div>
        <div>
          <Label className="text-xs">Hashtags (optional)</Label>
          <Input value={hashtags} onChange={(e) => setHashtags(e.target.value)} placeholder="#startups #buildinpublic" />
        </div>
        <div>
          <Label className="text-xs">Platforms</Label>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {PLATFORM_LIST.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => togglePlatform(p)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  platforms.includes(p)
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {PLATFORMS[p].name}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs">Pillar</Label>
            <Select value={pillarId || "none"} onValueChange={(v) => setPillarId(v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {pillars.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Cooldown (days)</Label>
            <Input
              type="number"
              min={1}
              max={365}
              value={cooldown}
              onChange={(e) => setCooldown(Math.max(1, Math.min(365, parseInt(e.target.value || "60", 10))))}
            />
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onClose(false)}>Cancel</Button>
        <Button onClick={save} disabled={busy}>{editing ? "Save" : "Create"}</Button>
      </DialogFooter>
    </DialogContent>
  );
}
