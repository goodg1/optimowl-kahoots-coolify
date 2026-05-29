import { Sparkles, CalendarDays } from "lucide-react";

interface Props {
  name: string;
  source: "holiday" | "niche";
}

export function AnchorDatePill({ name, source }: Props) {
  const Icon = source === "holiday" ? CalendarDays : Sparkles;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-[10px] text-muted-foreground">
      <Icon className="h-3 w-3" />
      {name}
    </span>
  );
}
