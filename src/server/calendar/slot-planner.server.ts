// Builds the date/platform slot grid and pre-assigns pillars deterministically.
// Runs entirely server-side. The AI never picks slots or pillars — only writes captions.

import type { Platform } from "@/lib/platforms";

export interface PlannerInput {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  postsPerWeek: Record<Platform, number>; // 0–14
  preferredTimes: Record<Platform, string[]>; // ["09:00", "18:00"]
  avoidWeekends: boolean;
  pillars: { id: string; name: string; target_percentage: number }[];
  anchors: { date: string; name: string; source: "holiday" | "niche" }[];
}

export interface PlannedSlot {
  index: number;
  date: string;        // YYYY-MM-DD
  platform: Platform;
  scheduledAt: string; // ISO
  pillarId: string | null;
  pillarName: string | null;
  anchor?: { name: string; source: "holiday" | "niche" };
}

const pad = (n: number) => String(n).padStart(2, "0");

function dateRange(startISO: string, endISO: string): Date[] {
  const out: Date[] = [];
  const s = new Date(startISO + "T00:00:00");
  const e = new Date(endISO + "T00:00:00");
  for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    out.push(new Date(d));
  }
  return out;
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Distribute N posts across D days as evenly as possible, returning chosen day-indices.
function evenPick(numDays: number, count: number): Set<number> {
  const out = new Set<number>();
  if (count <= 0 || numDays <= 0) return out;
  if (count >= numDays) {
    for (let i = 0; i < numDays; i++) out.add(i);
    return out;
  }
  const stride = numDays / count;
  for (let i = 0; i < count; i++) {
    out.add(Math.min(numDays - 1, Math.floor(i * stride + stride / 2)));
  }
  return out;
}

export function planSlots(input: PlannerInput): PlannedSlot[] {
  const allDays = dateRange(input.startDate, input.endDate);
  const eligibleDays = input.avoidWeekends
    ? allDays.filter((d) => d.getDay() !== 0 && d.getDay() !== 6)
    : allDays;

  if (eligibleDays.length === 0) return [];

  // Build anchor lookup
  const anchorByDate = new Map<string, { name: string; source: "holiday" | "niche" }>();
  for (const a of input.anchors) {
    if (!anchorByDate.has(a.date)) anchorByDate.set(a.date, { name: a.name, source: a.source });
  }

  const platforms = Object.keys(input.postsPerWeek) as Platform[];
  const totalDays = eligibleDays.length;
  const totalWeeks = Math.max(1, totalDays / 7);

  const slots: Omit<PlannedSlot, "index" | "pillarId" | "pillarName">[] = [];

  for (const platform of platforms) {
    const perWeek = Math.max(0, Math.min(14, Math.floor(input.postsPerWeek[platform] || 0)));
    if (perWeek === 0) continue;
    const totalForPlatform = Math.round(perWeek * totalWeeks);
    if (totalForPlatform === 0) continue;
    const picks = evenPick(totalDays, totalForPlatform);
    const times = input.preferredTimes[platform]?.length
      ? input.preferredTimes[platform]
      : ["09:00"];
    let timeIdx = 0;
    for (const dayIdx of [...picks].sort((a, b) => a - b)) {
      const day = eligibleDays[dayIdx];
      const [hh, mm] = (times[timeIdx % times.length] || "09:00").split(":").map(Number);
      timeIdx++;
      const scheduled = new Date(day);
      scheduled.setHours(hh || 9, mm || 0, 0, 0);
      const dk = dayKey(day);
      slots.push({
        date: dk,
        platform,
        scheduledAt: scheduled.toISOString(),
        anchor: anchorByDate.get(dk),
      });
    }
  }

  // Sort by scheduled time
  slots.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  // Distribute pillars by weighted shuffle to hit target percentages
  const assigned = assignPillars(slots.length, input.pillars);

  return slots.map((s, i) => ({
    index: i,
    ...s,
    pillarId: assigned[i]?.id ?? null,
    pillarName: assigned[i]?.name ?? null,
  }));
}

function assignPillars(
  count: number,
  pillars: { id: string; name: string; target_percentage: number }[],
): { id: string; name: string }[] {
  if (count === 0) return [];
  if (pillars.length === 0) return Array(count).fill(null);

  // Normalise weights — if all are 0, treat as equal weights.
  const totalWeight = pillars.reduce((sum, p) => sum + Math.max(0, p.target_percentage), 0);
  const weights = totalWeight > 0
    ? pillars.map((p) => Math.max(0, p.target_percentage) / totalWeight)
    : pillars.map(() => 1 / pillars.length);

  // Compute target count per pillar (largest-remainder method)
  const raw = weights.map((w) => w * count);
  const base = raw.map(Math.floor);
  const remainders = raw.map((r, i) => ({ i, frac: r - Math.floor(r) }));
  let allocated = base.reduce((a, b) => a + b, 0);
  remainders.sort((a, b) => b.frac - a.frac);
  let ri = 0;
  while (allocated < count) {
    base[remainders[ri % remainders.length].i] += 1;
    ri++;
    allocated++;
  }

  // Build a flat sequence then interleave so the same pillar isn't clustered.
  const buckets: { id: string; name: string }[][] = pillars.map((p, i) =>
    Array(base[i]).fill({ id: p.id, name: p.name }),
  );
  const interleaved: { id: string; name: string }[] = [];
  let remaining = count;
  while (remaining > 0) {
    let largestIdx = 0;
    for (let i = 1; i < buckets.length; i++) {
      if (buckets[i].length > buckets[largestIdx].length) largestIdx = i;
    }
    if (buckets[largestIdx].length === 0) break;
    interleaved.push(buckets[largestIdx].shift()!);
    remaining--;
  }
  return interleaved;
}
