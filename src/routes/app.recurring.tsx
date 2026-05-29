import { createFileRoute, Link } from "@tanstack/react-router";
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
import { Switch } from "@/components/ui/switch";
import { Plus, Play, Pause, Trash2, Sparkles, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { PLATFORM_LIST, PLATFORMS, type Platform } from "@/lib/platforms";
import {
  upsertRecurringTemplate,
  deleteRecurringTemplate,
  previewRRule,
  materializeNow,
} from "@/server/recurring.functions";
import { buildRRule, parseRRule } from "@/server/recurring/rrule";
import { CardListSkeleton } from "@/components/loading-skeletons";

export const Route = createFileRoute("/app/recurring")({
  head: () => ({ meta: [{ title: "Recurring — OptimOwl KaHoots" }] }),
  component: RecurringPage,
});

interface TemplateRow {
  id: string;
  name: string;
  pillar_id: string | null;
  platforms: Platform[];
  rrule: string;
  prompt: string;
  status: "active" | "paused";
  last_materialized_at: string | null;
}

interface PillarRow { id: string; name: string; color: string; }

function RecurringPage() {
  const { current } = useWorkspace();
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [pillars, setPillars] = useState<PillarRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<TemplateRow | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!current) return;
    setLoading(true);
    const [t, p] = await Promise.all([
      supabase
        .from("recurring_templates")
        .select("id, name, pillar_id, platforms, rrule, prompt, status, last_materialized_at")
        .eq("workspace_id", current.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("content_pillars")
        .select("id, name, color")
        .eq("workspace_id", current.id),
    ]);
    setRows((t.data ?? []) as any);
    setPillars((p.data ?? []) as any);
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [current?.id]);

  const toggleStatus = async (row: TemplateRow) => {
    const next = row.status === "active" ? "paused" : "active";
    await supabase.from("recurring_templates").update({ status: next }).eq("id", row.id);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this template? Already-created drafts stay.")) return;
    const r = await deleteRecurringTemplate({ data: { id } });
    if (!r.ok) toast.error(r.error);
    else { toast.success("Deleted"); load(); }
  };

  const runNow = async () => {
    if (!current) return;
    setBusy(true);
    const r = await materializeNow({ data: { workspaceId: current.id } });
    setBusy(false);
    if (!r.ok) return;
    toast.success(`Created ${r.created} draft${r.created === 1 ? "" : "s"}`);
    load();
  };

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Recurring templates</h1>
          <p className="text-xs text-muted-foreground">
            Set a cadence and a brief — drafts get auto-created 14 days ahead. Review on the calendar.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={runNow} disabled={busy}>
            <RefreshCcw className={`mr-1.5 h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            Materialize now
          </Button>
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(null)}><Plus className="mr-1.5 h-4 w-4" /> New template</Button>
            </DialogTrigger>
            <TemplateDialog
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
        <CardListSkeleton rows={3} />
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <Sparkles className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <h2 className="mb-1 text-sm font-medium">No recurring templates yet</h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Create one to keep your calendar full automatically.
          </p>
          <Button onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus className="mr-1.5 h-4 w-4" /> New template
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const pillar = pillars.find((p) => p.id === row.pillar_id);
            return (
              <div key={row.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{row.name}</h3>
                      <Badge variant={row.status === "active" ? "default" : "secondary"} className="capitalize">
                        {row.status}
                      </Badge>
                      {pillar && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px]"
                          style={{ borderColor: pillar.color, color: pillar.color }}
                        >
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: pillar.color }} />
                          {pillar.name}
                        </span>
                      )}
                    </div>
                    <p className="mb-2 line-clamp-2 text-xs text-muted-foreground">{row.prompt}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-muted-foreground">Cadence:</span>
                      <code className="rounded bg-secondary px-1.5 py-0.5 text-[11px]">{row.rrule}</code>
                      <span className="text-muted-foreground">·</span>
                      {row.platforms.map((p) => (
                        <span
                          key={p}
                          className="grid h-4 w-4 place-items-center rounded-full text-[8px] font-bold text-white"
                          style={{ background: PLATFORMS[p].colorVar }}
                          title={PLATFORMS[p].name}
                        >
                          {PLATFORMS[p].shortLabel}
                        </span>
                      ))}
                      {row.last_materialized_at && (
                        <span className="text-muted-foreground">
                          · last run {format(new Date(row.last_materialized_at), "MMM d, h:mm a")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => toggleStatus(row)} title={row.status === "active" ? "Pause" : "Resume"}>
                      {row.status === "active" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => { setEditing(row); setOpen(true); }}>
                      Edit
                    </Button>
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

      <p className="mt-6 text-xs text-muted-foreground">
        Drafts created from templates appear in the <Link to="/app/calendar" className="text-primary underline">calendar</Link> and
        {" "}<Link to="/app/queue" className="text-primary underline">queue</Link> as <em>draft</em>. Schedule them when you're ready.
      </p>
    </div>
  );
}

const DAY_OPTIONS: { id: number; label: string }[] = [
  { id: 1, label: "Mon" }, { id: 2, label: "Tue" }, { id: 3, label: "Wed" },
  { id: 4, label: "Thu" }, { id: 5, label: "Fri" }, { id: 6, label: "Sat" }, { id: 0, label: "Sun" },
];

function TemplateDialog({
  open, editing, pillars, workspaceId, onClose,
}: {
  open: boolean;
  editing: TemplateRow | null;
  pillars: PillarRow[];
  workspaceId: string;
  onClose: (reload: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [pillarId, setPillarId] = useState<string>("");
  const [platforms, setPlatforms] = useState<Platform[]>(["linkedin"]);
  const [freq, setFreq] = useState<"DAILY" | "WEEKLY" | "MONTHLY">("WEEKLY");
  const [days, setDays] = useState<number[]>([1]);
  const [hour, setHour] = useState(9);
  const [prompt, setPrompt] = useState("");
  const [tone, setTone] = useState("");
  const [includeCta, setIncludeCta] = useState(false);
  const [includeImageBrief, setIncludeImageBrief] = useState(false);
  const [preview, setPreview] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const r = parseRRule(editing.rrule);
      setName(editing.name);
      setPillarId(editing.pillar_id ?? "");
      setPlatforms(editing.platforms);
      setFreq(r.freq);
      setDays(r.byDay.length ? r.byDay : [1]);
      setHour(r.byHour);
      setPrompt(editing.prompt);
    } else {
      setName(""); setPillarId(""); setPlatforms(["linkedin"]);
      setFreq("WEEKLY"); setDays([1]); setHour(9);
      setPrompt(""); setTone(""); setIncludeCta(false); setIncludeImageBrief(false);
    }
    setPreview([]);
  }, [open, editing]);

  const rrule = buildRRule({ freq, byDay: freq === "WEEKLY" ? days : [], byHour: hour, byMinute: 0 });

  const doPreview = async () => {
    const r = await previewRRule({ data: { rrule, count: 5 } });
    if (r.ok) setPreview(r.dates);
  };

  const togglePlatform = (p: Platform) => {
    setPlatforms((cur) => cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]);
  };
  const toggleDay = (d: number) => {
    setDays((cur) => cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort());
  };

  const save = async () => {
    if (!name.trim() || !prompt.trim() || platforms.length === 0) {
      toast.error("Fill name, brief, and at least one platform");
      return;
    }
    setBusy(true);
    const r = await upsertRecurringTemplate({
      data: {
        id: editing?.id,
        workspaceId,
        name: name.trim(),
        pillarId: pillarId || null,
        platforms,
        rrule,
        timezone: "UTC",
        prompt: prompt.trim(),
        tone: tone.trim() || null,
        includeCta,
        includeImageBrief,
        status: "active",
      },
    });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(editing ? "Template updated" : "Template created");
    onClose(true);
  };

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>{editing ? "Edit template" : "New recurring template"}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 py-2">
        <div>
          <Label className="text-xs">Name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Monday tip thread" />
        </div>

        <div>
          <Label className="text-xs">Brief (what should the AI write each time?)</Label>
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="A quick, actionable tip for indie founders about shipping faster."
          />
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
            <Label className="text-xs">Tone (optional)</Label>
            <Input value={tone} onChange={(e) => setTone(e.target.value)} placeholder="punchy, conversational" />
          </div>
        </div>

        <div>
          <Label className="text-xs">Platforms</Label>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {PLATFORM_LIST.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => togglePlatform(p)}
                className={`rounded-full border px-3 py-1 text-xs capitalize ${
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

        <div className="rounded-lg border border-border p-3">
          <Label className="text-xs">Cadence</Label>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Select value={freq} onValueChange={(v) => setFreq(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="DAILY">Daily</SelectItem>
                <SelectItem value="WEEKLY">Weekly</SelectItem>
                <SelectItem value="MONTHLY">Monthly</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <Label className="text-xs">at</Label>
              <Input
                type="number"
                min={0}
                max={23}
                value={hour}
                onChange={(e) => setHour(Math.max(0, Math.min(23, parseInt(e.target.value || "9", 10))))}
                className="w-20"
              />
              <span className="text-xs text-muted-foreground">:00 UTC</span>
            </div>
          </div>
          {freq === "WEEKLY" && (
            <div className="mt-2 flex flex-wrap gap-1">
              {DAY_OPTIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleDay(d.id)}
                  className={`rounded-md border px-2 py-1 text-xs ${
                    days.includes(d.id) ? "border-foreground bg-foreground text-background" : "border-border"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 flex items-center justify-between">
            <code className="rounded bg-secondary px-1.5 py-0.5 text-[11px]">{rrule}</code>
            <Button variant="ghost" size="sm" onClick={doPreview}>Preview next 5</Button>
          </div>
          {preview.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
              {preview.map((d) => <li key={d}>· {format(new Date(d), "EEE MMM d, h:mm a")}</li>)}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-6">
          <label className="flex items-center gap-2 text-xs">
            <Switch checked={includeCta} onCheckedChange={setIncludeCta} />
            Include CTA
          </label>
          <label className="flex items-center gap-2 text-xs">
            <Switch checked={includeImageBrief} onCheckedChange={setIncludeImageBrief} />
            Include image brief
          </label>
        </div>
      </div>

      <DialogFooter>
        <Button variant="ghost" onClick={() => onClose(false)}>Cancel</Button>
        <Button onClick={save} disabled={busy}>{editing ? "Save" : "Create"}</Button>
      </DialogFooter>
    </DialogContent>
  );
}
