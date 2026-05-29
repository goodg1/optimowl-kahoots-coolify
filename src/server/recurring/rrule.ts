// Tiny RRULE-ish parser. Supports a practical subset:
//   FREQ=DAILY|WEEKLY|MONTHLY
//   INTERVAL=<n>          (default 1)
//   BYDAY=MO,TU,WE,...    (weekly only)
//   BYMONTHDAY=<d>        (monthly only)
//   BYHOUR=<h>            (default 9)
//   BYMINUTE=<m>          (default 0)
//
// Stored as a single string like: "FREQ=WEEKLY;BYDAY=MO,WE;BYHOUR=9;BYMINUTE=0"

export interface ParsedRule {
  freq: "DAILY" | "WEEKLY" | "MONTHLY";
  interval: number;
  byDay: number[]; // 0=Sun..6=Sat
  byMonthDay?: number;
  byHour: number;
  byMinute: number;
}

const DAY_MAP: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

export function parseRRule(s: string): ParsedRule {
  const parts = Object.fromEntries(
    s
      .split(";")
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const [k, v] = p.split("=");
        return [k.toUpperCase(), (v ?? "").toUpperCase()];
      }),
  );
  const freq = (parts.FREQ ?? "WEEKLY") as ParsedRule["freq"];
  const interval = Math.max(1, parseInt(parts.INTERVAL ?? "1", 10) || 1);
  const byDay = (parts.BYDAY ?? "")
    .split(",")
    .map((d) => DAY_MAP[d.trim()])
    .filter((n) => Number.isInteger(n));
  const byMonthDay = parts.BYMONTHDAY ? parseInt(parts.BYMONTHDAY, 10) : undefined;
  const byHour = clampInt(parts.BYHOUR, 9, 0, 23);
  const byMinute = clampInt(parts.BYMINUTE, 0, 0, 59);
  return { freq, interval, byDay, byMonthDay, byHour, byMinute };
}

function clampInt(v: string | undefined, def: number, min: number, max: number): number {
  const n = parseInt(v ?? "", 10);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

export function buildRRule(r: Partial<ParsedRule>): string {
  const parts: string[] = [`FREQ=${r.freq ?? "WEEKLY"}`];
  if (r.interval && r.interval > 1) parts.push(`INTERVAL=${r.interval}`);
  if (r.byDay?.length) {
    const inv: Record<number, string> = { 0: "SU", 1: "MO", 2: "TU", 3: "WE", 4: "TH", 5: "FR", 6: "SA" };
    parts.push(`BYDAY=${r.byDay.map((d) => inv[d]).join(",")}`);
  }
  if (r.byMonthDay) parts.push(`BYMONTHDAY=${r.byMonthDay}`);
  parts.push(`BYHOUR=${r.byHour ?? 9}`);
  parts.push(`BYMINUTE=${r.byMinute ?? 0}`);
  return parts.join(";");
}

// Expand a rule into datetimes within [from, to). Returns ISO strings (UTC).
// `timezone` is informational for v1 — we treat hours as UTC. This is a
// known simplification; users can shift via preferred_post_hour later.
export function expandRule(rule: ParsedRule, from: Date, to: Date, max = 60): string[] {
  const out: string[] = [];
  const cursor = new Date(from);
  cursor.setUTCHours(0, 0, 0, 0);

  let safety = 0;
  while (cursor < to && out.length < max && safety < 500) {
    safety++;
    const matches = matchesRule(cursor, rule, from);
    if (matches) {
      const dt = new Date(cursor);
      dt.setUTCHours(rule.byHour, rule.byMinute, 0, 0);
      if (dt >= from && dt < to) out.push(dt.toISOString());
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

function matchesRule(date: Date, rule: ParsedRule, anchor: Date): boolean {
  if (rule.freq === "DAILY") {
    if (rule.interval === 1) return true;
    const days = Math.floor((date.getTime() - anchorMidnight(anchor).getTime()) / 86400000);
    return days >= 0 && days % rule.interval === 0;
  }
  if (rule.freq === "WEEKLY") {
    if (rule.byDay.length && !rule.byDay.includes(date.getUTCDay())) return false;
    if (rule.interval === 1) return true;
    const anchorWeekStart = startOfWeekUTC(anchor);
    const weeks = Math.floor((startOfWeekUTC(date).getTime() - anchorWeekStart.getTime()) / (7 * 86400000));
    return weeks >= 0 && weeks % rule.interval === 0;
  }
  if (rule.freq === "MONTHLY") {
    const dom = rule.byMonthDay ?? anchor.getUTCDate();
    if (date.getUTCDate() !== dom) return false;
    if (rule.interval === 1) return true;
    const months =
      (date.getUTCFullYear() - anchor.getUTCFullYear()) * 12 +
      (date.getUTCMonth() - anchor.getUTCMonth());
    return months >= 0 && months % rule.interval === 0;
  }
  return false;
}

function anchorMidnight(d: Date): Date {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}
function startOfWeekUTC(d: Date): Date {
  const x = anchorMidnight(d);
  x.setUTCDate(x.getUTCDate() - x.getUTCDay());
  return x;
}
