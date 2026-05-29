import { Card } from "@/components/ui/card";

export interface MixRow {
  pillar_id: string;
  name: string;
  color: string;
  target_percentage: number;
  actual_count: number;
  actual_percentage: number;
}

export function BalanceChart({ rows }: { rows: MixRow[] }) {
  if (rows.length === 0) {
    return (
      <Card className="p-5 text-sm text-muted-foreground">
        Create a pillar and tag some posts to see your content mix.
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <h3 className="mb-1 text-sm font-semibold">Mix · last 30 days</h3>
      <p className="mb-4 text-xs text-muted-foreground">
        How your posts are spread across pillars vs your targets.
      </p>

      <div className="mb-4 flex h-3 w-full overflow-hidden rounded-full bg-muted">
        {rows.map((r) => (
          <div
            key={r.pillar_id}
            title={`${r.name} · ${r.actual_percentage}%`}
            style={{ width: `${r.actual_percentage}%`, background: r.color }}
          />
        ))}
      </div>

      <ul className="space-y-2">
        {rows.map((r) => {
          const delta = Number(r.actual_percentage) - r.target_percentage;
          const tag =
            r.target_percentage === 0
              ? null
              : delta < -10
              ? { label: "underweight", cls: "bg-warning/15 text-warning-foreground border-warning/30" }
              : delta > 10
              ? { label: "overweight", cls: "bg-accent text-accent-foreground border-border" }
              : { label: "on target", cls: "bg-success/15 text-success-foreground border-success/30" };
          return (
            <li key={r.pillar_id} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                <span className="truncate">{r.name}</span>
              </span>
              <span className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">
                  {r.actual_count} · {r.actual_percentage}%
                  {r.target_percentage > 0 && <span className="opacity-70"> / {r.target_percentage}%</span>}
                </span>
                {tag && (
                  <span className={`rounded-full border px-2 py-0.5 ${tag.cls}`}>{tag.label}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
