// Built-in regional holiday dataset. Deliberately small + offline. v1 covers
// well-known fixed-date holidays for a handful of countries. Easter-derived
// or lunar holidays are intentionally skipped (would need a calculator).

export interface Holiday {
  date: string; // YYYY-MM-DD (year is filled at lookup time)
  name: string;
  type: "public" | "observance";
}

interface HolidayRule {
  // Fixed month/day, or "last-monday-of-may" style — we keep it simple: only fixed for v1.
  month: number; // 1-12
  day: number;
  name: string;
  type?: "public" | "observance";
}

const RULES: Record<string, HolidayRule[]> = {
  US: [
    { month: 1, day: 1, name: "New Year's Day" },
    { month: 2, day: 14, name: "Valentine's Day", type: "observance" },
    { month: 3, day: 17, name: "St. Patrick's Day", type: "observance" },
    { month: 7, day: 4, name: "Independence Day" },
    { month: 10, day: 31, name: "Halloween", type: "observance" },
    { month: 11, day: 11, name: "Veterans Day" },
    { month: 12, day: 24, name: "Christmas Eve", type: "observance" },
    { month: 12, day: 25, name: "Christmas Day" },
    { month: 12, day: 31, name: "New Year's Eve", type: "observance" },
  ],
  GB: [
    { month: 1, day: 1, name: "New Year's Day" },
    { month: 2, day: 14, name: "Valentine's Day", type: "observance" },
    { month: 3, day: 17, name: "St. Patrick's Day", type: "observance" },
    { month: 10, day: 31, name: "Halloween", type: "observance" },
    { month: 11, day: 5, name: "Bonfire Night", type: "observance" },
    { month: 12, day: 25, name: "Christmas Day" },
    { month: 12, day: 26, name: "Boxing Day" },
    { month: 12, day: 31, name: "New Year's Eve", type: "observance" },
  ],
  IN: [
    { month: 1, day: 1, name: "New Year's Day" },
    { month: 1, day: 26, name: "Republic Day" },
    { month: 8, day: 15, name: "Independence Day" },
    { month: 10, day: 2, name: "Gandhi Jayanti" },
    { month: 12, day: 25, name: "Christmas Day" },
  ],
  DE: [
    { month: 1, day: 1, name: "Neujahr" },
    { month: 5, day: 1, name: "Tag der Arbeit" },
    { month: 10, day: 3, name: "Tag der Deutschen Einheit" },
    { month: 12, day: 24, name: "Heiligabend", type: "observance" },
    { month: 12, day: 25, name: "Weihnachten" },
    { month: 12, day: 26, name: "Zweiter Weihnachtstag" },
  ],
  FR: [
    { month: 1, day: 1, name: "Jour de l'An" },
    { month: 5, day: 1, name: "Fête du Travail" },
    { month: 5, day: 8, name: "Victoire 1945" },
    { month: 7, day: 14, name: "Fête Nationale" },
    { month: 11, day: 11, name: "Armistice" },
    { month: 12, day: 25, name: "Noël" },
  ],
  BR: [
    { month: 1, day: 1, name: "Confraternização Universal" },
    { month: 4, day: 21, name: "Tiradentes" },
    { month: 5, day: 1, name: "Dia do Trabalho" },
    { month: 9, day: 7, name: "Independência" },
    { month: 10, day: 12, name: "Nossa Senhora Aparecida" },
    { month: 11, day: 15, name: "Proclamação da República" },
    { month: 12, day: 25, name: "Natal" },
  ],
  JP: [
    { month: 1, day: 1, name: "元日" },
    { month: 2, day: 11, name: "建国記念の日" },
    { month: 4, day: 29, name: "昭和の日" },
    { month: 5, day: 3, name: "憲法記念日" },
    { month: 5, day: 5, name: "こどもの日" },
    { month: 11, day: 3, name: "文化の日" },
    { month: 12, day: 25, name: "Christmas", type: "observance" },
  ],
  AU: [
    { month: 1, day: 1, name: "New Year's Day" },
    { month: 1, day: 26, name: "Australia Day" },
    { month: 4, day: 25, name: "Anzac Day" },
    { month: 12, day: 25, name: "Christmas Day" },
    { month: 12, day: 26, name: "Boxing Day" },
  ],
  CA: [
    { month: 1, day: 1, name: "New Year's Day" },
    { month: 7, day: 1, name: "Canada Day" },
    { month: 11, day: 11, name: "Remembrance Day" },
    { month: 12, day: 25, name: "Christmas Day" },
    { month: 12, day: 26, name: "Boxing Day" },
  ],
};

const pad = (n: number) => String(n).padStart(2, "0");

export function getHolidaysInRange(
  region: string,
  start: Date,
  end: Date,
): Holiday[] {
  const code = (region || "").toUpperCase();
  const rules = RULES[code] ?? [];
  const out: Holiday[] = [];
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();
  for (let year = startYear; year <= endYear; year++) {
    for (const r of rules) {
      const d = new Date(year, r.month - 1, r.day);
      if (d >= start && d <= end) {
        out.push({
          date: `${year}-${pad(r.month)}-${pad(r.day)}`,
          name: r.name,
          type: r.type ?? "public",
        });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const SUPPORTED_REGIONS = Object.keys(RULES);
