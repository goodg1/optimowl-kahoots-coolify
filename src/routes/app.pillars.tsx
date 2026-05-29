import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { deletePillar, reorderPillars, suggestPillars, upsertPillar } from "@/server/pillars.functions";
import { pillarMix } from "@/server/graph.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardListSkeleton } from "@/components/loading-skeletons";
import { PillarForm, type PillarRow } from "@/components/pillars/pillar-form";
import { BalanceChart, type MixRow } from "@/components/pillars/balance-chart";
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, Sparkles, Network, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/app/pillars")({
  head: () => ({ meta: [{ title: "Pillars — OptimOwl KaHoots" }] }),
  component: PillarsLayout,
});

function PillarsLayout() {
  const loc = useLocation();
  const isGraph = loc.pathname.endsWith("/graph");

  return (
    <div className="grid h-screen grid-rows-[auto_1fr] overflow-hidden">
      <header className="flex items-center justify-between border-b border-border bg-card px-6 py-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Content pillars</h1>
          <p className="text-xs text-muted-foreground">Define your themes — see how every post connects.</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1 text-sm">
          <Link
            to="/app/pillars"
            className={`rounded-md px-3 py-1 ${!isGraph ? "bg-foreground text-background" : "text-muted-foreground"}`}
          >
            Pillars
          </Link>
          <Link
            to="/app/pillars/graph"
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 ${isGraph ? "bg-foreground text-background" : "text-muted-foreground"}`}
          >
            <Network className="h-3.5 w-3.5" /> Graph
          </Link>
        </div>
      </header>
      <div className="min-h-0 overflow-y-auto">
        {isGraph ? <Outlet /> : <PillarsList />}
      </div>
    </div>
  );
}

function PillarsList() {
  const { current } = useWorkspace();
  const [pillars, setPillars] = useState<PillarRow[]>([]);
  const [mix, setMix] = useState<MixRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<PillarRow | null>(null);
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<PillarRow | null>(null);
  const [suggesting, setSuggesting] = useState(false);

  const reorderFn = useServerFn(reorderPillars);
  const deleteFn = useServerFn(deletePillar);
  const suggestFn = useServerFn(suggestPillars);
  const upsertFn = useServerFn(upsertPillar);
  const mixFn = useServerFn(pillarMix);

  const refresh = useCallback(async () => {
    if (!current) return;
    setLoading(true);
    const [{ data }, m] = await Promise.all([
      supabase
        .from("content_pillars")
        .select("id, name, description, color, target_percentage, position")
        .eq("workspace_id", current.id)
        .order("position"),
      mixFn({ data: { workspaceId: current.id } }),
    ]);
    setPillars((data ?? []) as PillarRow[]);
    setMix(m.rows as MixRow[]);
    setLoading(false);
  }, [current, mixFn]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const move = async (idx: number, dir: -1 | 1) => {
    const next = [...pillars];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    setPillars(next);
    if (current) {
      await reorderFn({ data: { workspaceId: current.id, ordered: next.map((p) => p.id) } });
      refresh();
    }
  };

  const remove = async () => {
    if (!confirmDelete) return;
    try {
      await deleteFn({ data: { id: confirmDelete.id } });
      toast.success("Pillar deleted");
      setConfirmDelete(null);
      refresh();
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    }
  };

  const suggest = async () => {
    if (!current) return;
    setSuggesting(true);
    try {
      const r = await suggestFn({ data: { workspaceId: current.id } });
      if (!r.ok) { toast.error(r.error ?? "AI failed"); return; }
      let pos = pillars.length;
      for (const s of r.suggestions) {
        await upsertFn({
          data: {
            workspaceId: current.id,
            name: s.name,
            description: s.description,
            color: s.color,
            target_percentage: s.target_percentage,
            position: pos++,
          },
        });
      }
      toast.success(`Added ${r.suggestions.length} pillars`);
      refresh();
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-[1fr_380px]">
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Your pillars</h2>
          <div className="flex gap-2">
            {pillars.length === 0 && (
              <Button variant="outline" size="sm" onClick={suggest} disabled={suggesting}>
                {suggesting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
                Suggest from brand
              </Button>
            )}
            <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}>
              <Plus className="mr-1.5 h-4 w-4" /> New pillar
            </Button>
          </div>
        </div>

        {loading ? (
          <CardListSkeleton rows={4} />
        ) : pillars.length === 0 ? (
          <Card className="p-8 text-center">
            <Network className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <h3 className="mb-1 font-semibold">No pillars yet</h3>
            <p className="mb-4 text-sm text-muted-foreground">
              Pillars are recurring themes your content revolves around — like Education, Product, Behind the scenes.
            </p>
            <div className="flex justify-center gap-2">
              <Button variant="outline" onClick={suggest} disabled={suggesting}>
                {suggesting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
                Suggest from brand
              </Button>
              <Button onClick={() => { setEditing(null); setOpen(true); }}>
                <Plus className="mr-1.5 h-4 w-4" /> New pillar
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-2">
            {pillars.map((p, idx) => (
              <Card key={p.id} className="flex items-start gap-3 p-3">
                <span
                  className="mt-1 h-4 w-4 shrink-0 rounded-full ring-2 ring-background"
                  style={{ background: p.color }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{p.name}</span>
                    {p.target_percentage > 0 && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                        target {p.target_percentage}%
                      </span>
                    )}
                  </div>
                  {p.description && <p className="mt-0.5 text-xs text-muted-foreground">{p.description}</p>}
                </div>
                <div className="flex items-center gap-0.5">
                  <Button size="icon" variant="ghost" disabled={idx === 0} onClick={() => move(idx, -1)} title="Move up">
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" disabled={idx === pillars.length - 1} onClick={() => move(idx, 1)} title="Move down">
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => { setEditing(p); setOpen(true); }} title="Edit">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => setConfirmDelete(p)} title="Delete">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <BalanceChart rows={mix} />
      </div>

      <PillarForm
        open={open}
        onOpenChange={setOpen}
        pillar={editing}
        onSaved={refresh}
        defaultPosition={pillars.length}
      />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{confirmDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Posts will keep their captions, but lose this pillar tag. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
