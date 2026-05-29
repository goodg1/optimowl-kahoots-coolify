import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Check } from "lucide-react";

interface Pillar {
  id: string;
  name: string;
  color: string;
}

export function PillarPicker({
  workspaceId,
  value,
  onChange,
}: {
  workspaceId: string | undefined;
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [pillars, setPillars] = useState<Pillar[]>([]);

  useEffect(() => {
    if (!workspaceId) return;
    supabase
      .from("content_pillars")
      .select("id, name, color")
      .eq("workspace_id", workspaceId)
      .order("position")
      .then(({ data }) => setPillars((data ?? []) as Pillar[]));
  }, [workspaceId]);

  if (!workspaceId) return null;
  if (pillars.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No pillars yet. Create some in <span className="font-medium">Pillars</span> to categorize this post.
      </p>
    );
  }

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div className="flex flex-wrap gap-2">
      {pillars.map((p) => {
        const active = value.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => toggle(p.id)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
              active ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-secondary"
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            {p.name}
            {active && <Check className="h-3 w-3" />}
          </button>
        );
      })}
    </div>
  );
}
