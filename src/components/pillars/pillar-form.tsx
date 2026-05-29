import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useServerFn } from "@tanstack/react-start";
import { upsertPillar } from "@/server/pillars.functions";
import { useWorkspace } from "@/lib/workspace";
import { toast } from "sonner";

export interface PillarRow {
  id: string;
  name: string;
  description: string | null;
  color: string;
  target_percentage: number;
  position: number;
}

const PRESETS = ["#6366f1", "#ec4899", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ef4444", "#14b8a6"];

export function PillarForm({
  open,
  onOpenChange,
  pillar,
  onSaved,
  defaultPosition,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  pillar?: PillarRow | null;
  onSaved: () => void;
  defaultPosition?: number;
}) {
  const { current } = useWorkspace();
  const upsert = useServerFn(upsertPillar);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(PRESETS[0]);
  const [target, setTarget] = useState(20);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(pillar?.name ?? "");
      setDescription(pillar?.description ?? "");
      setColor(pillar?.color ?? PRESETS[0]);
      setTarget(pillar?.target_percentage ?? 20);
    }
  }, [open, pillar]);

  const save = async () => {
    if (!current || !name.trim()) return;
    setBusy(true);
    try {
      await upsert({
        data: {
          id: pillar?.id,
          workspaceId: current.id,
          name: name.trim(),
          description: description.trim() || null,
          color,
          target_percentage: target,
          position: pillar?.position ?? defaultPosition ?? 0,
        },
      });
      toast.success(pillar ? "Pillar updated" : "Pillar created");
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e.message ?? "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{pillar ? "Edit pillar" : "New content pillar"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="text-xs">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Education" />
          </div>
          <div>
            <Label className="text-xs">Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What kind of posts belong here?"
              className="min-h-[70px]"
            />
          </div>
          <div>
            <Label className="text-xs">Color</Label>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={c}
                  className={`h-7 w-7 rounded-full border-2 transition ${color === c ? "border-foreground scale-110" : "border-transparent"}`}
                  style={{ background: c }}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border border-border bg-transparent"
              />
            </div>
          </div>
          <div>
            <Label className="text-xs">Target mix: {target}%</Label>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full accent-foreground"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={busy || !name.trim()}>{busy ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
