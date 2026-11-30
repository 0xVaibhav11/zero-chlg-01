export const REPORT_DATE = "2025-10-31";
type Period = "week" | "month" | "quarter" | "year";
export type DatePhrase =
  | "today" | "yesterday" | "day before yesterday" | "last weekend"
  | `${"this" | "last" | "previous"} ${Period}`
  | `${Period} to date` | "wtd" | "mtd" | "qtd" | "ytd"
  | `${"last" | "past"} ${number} ${"day" | "days"}`
  | `${number} ${"day" | "days"} ago`;

function shiftDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function range(start: Date, end: Date) {
  if (!(start.getUTCFullYear() >= 0 && end.getUTCFullYear() <= 9999)) {
    throw new RangeError("Date range is outside YYYY-MM-DD bounds");
  }
  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}

const aliases = new Map<string, DatePhrase>([
  ["wtd", "this week"], ["mtd", "this month"], ["qtd", "this quarter"], ["ytd", "this year"],
]);

export function resolveDateRange(phrase: string, today = REPORT_DATE) {
  const date = new Date(`${today}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== today) {
    throw new RangeError("Expected a reporting date in YYYY-MM-DD format");
  }

  const input = phrase.trim().toLowerCase().replace(/\s+/g, " ");
  const key = aliases.get(input) ?? input.replace(/^(week|month|quarter|year)[ -]to[ -]date$/, "this $1");
  if (key === "today") return range(date, date);
  const ago = /^(\d+) days? ago$/.exec(key);
  if (key === "yesterday" || key === "day before yesterday" || ago) {
    const days = ago ? Number(ago[1]) : key === "yesterday" ? 1 : 2;
    const day = shiftDays(date, -days);
    return range(day, day);
  }

  const rolling = /^(?:past|last) ([1-9]\d*) days?$/.exec(key);
  if (rolling) return range(shiftDays(date, 1 - Number(rolling[1])), date);

  const monday = shiftDays(date, -((date.getUTCDay() + 6) % 7));
  if (key === "last weekend") return range(shiftDays(monday, -2), shiftDays(monday, -1));

  const period = /^(this|last|previous) (week|month|quarter|year)$/.exec(key);
  if (!period) throw new RangeError(`Unknown date phrase: ${phrase}`);
  const [, which, unit] = period;
  if (unit === "week") {
    return which === "this" ? range(monday, date) : range(shiftDays(monday, -7), shiftDays(monday, -1));
  }

  const months = unit === "year" ? 12 : unit === "quarter" ? 3 : 1;
  const start = new Date(date);
  start.setUTCMonth(date.getUTCMonth() - date.getUTCMonth() % months, 1);
  if (which === "this") return range(start, date);
  const end = shiftDays(start, -1);
  start.setUTCMonth(start.getUTCMonth() - months);
  return range(start, end);
}
