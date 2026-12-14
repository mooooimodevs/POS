export { rp, rpShort, pct } from "@/features/demo/format";

const qf = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

/** Postgres numeric arrives as string from PostgREST; normalise. */
export const num = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));

/** 62.000 gram -> "62 kg"; keeps small amounts in the base unit. */
export function qty(n: number, unit: string): string {
  const a = Math.abs(n);
  if (unit === "gram" && a >= 1000) return `${qf.format(n / 1000)} kg`;
  if (unit === "ml" && a >= 1000) return `${qf.format(n / 1000)} L`;
  return `${qf.format(n)} ${unit}`;
}

export function date(d: string | null | undefined): string {
  if (!d) return "–";
  return new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
}

export function dateTime(d: string): string {
  return new Date(d).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
}

/** YYYY-MM-DD in Asia/Jakarta, offset by whole days. */
export function isoDay(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}
