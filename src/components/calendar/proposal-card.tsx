import { useState } from "react";
import { format } from "date-fns";
import { Trash2, RefreshCw, Edit3, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PLATFORMS, type Platform } from "@/lib/platforms";
import { AnchorDatePill } from "./anchor-date-pill";

export interface ProposalItem {
  index: number;
  scheduledAt: string;
  date: string;
  platform: Platform;
  pillarId: string | null;
  pillarName: string | null;
  caption: string;
  hashtags: string[];
  imageBrief?: string;
  cta?: string;
  anchor?: { name: string; source: "holiday" | "niche" };
}

interface Props {
  item: ProposalItem;
  pillarColor?: string;
  selected: boolean;
  onToggleSelect: () => void;
  onChange: (next: ProposalItem) => void;
  onDelete: () => void;
  onRegenerate: () => void;
  regenerating?: boolean;
}

export function ProposalCard({
  item,
  pillarColor,
  selected,
  onToggleSelect,
  onChange,
  onDelete,
  onRegenerate,
  regenerating,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.caption);

  const platform = PLATFORMS[item.platform];

  return (
    <div className="relative flex gap-0 overflow-hidden rounded-lg border border-border bg-card">
      <div
        className="w-1.5 shrink-0"
        style={{ background: pillarColor ?? "hsl(var(--muted-foreground))" }}
      />
      <div className="flex-1 p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelect}
            className="h-3.5 w-3.5 cursor-pointer rounded border-border"
          />
          <span className="text-xs font-medium">{format(new Date(item.scheduledAt), "EEE MMM d · h:mma")}</span>
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-medium uppercase"
            style={{ background: platform.colorVar, color: "white" }}
          >
            {platform.shortLabel}
          </span>
          {item.pillarName && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
              {item.pillarName}
            </span>
          )}
          {item.anchor && <AnchorDatePill name={item.anchor.name} source={item.anchor.source} />}
          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onRegenerate}
              disabled={regenerating}
              title="Regenerate this post"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} />
            </Button>
            {!editing && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => {
                  setDraft(item.caption);
                  setEditing(true);
                }}
                title="Edit caption"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onDelete}
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {editing ? (
          <div className="space-y-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={4}
              className="text-sm"
            />
            <div className="flex justify-end gap-1">
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                <X className="mr-1 h-3 w-3" /> Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  onChange({ ...item, caption: draft });
                  setEditing(false);
                }}
              >
                <Check className="mr-1 h-3 w-3" /> Save
              </Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.caption || <span className="italic text-muted-foreground">(no caption — try regenerating)</span>}</p>
        )}

        {item.hashtags?.length > 0 && (
          <div className="mt-2 text-xs text-primary">{item.hashtags.join(" ")}</div>
        )}
        {item.cta && (
          <div className="mt-2 text-xs">
            <span className="font-medium text-muted-foreground">CTA: </span>
            <span>{item.cta}</span>
          </div>
        )}
        {item.imageBrief && (
          <div className="mt-1 text-xs text-muted-foreground">
            <span className="font-medium">🎨 Image: </span>
            {item.imageBrief}
          </div>
        )}
      </div>
    </div>
  );
}
