export type ActionState = { error?: string; ok?: string } | null;

export function fail(error: { message: string } | null | undefined, fallback = "Terjadi kesalahan."): ActionState {
  return { error: error?.message || fallback };
}

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function numOrNull(fd: FormData, key: string): number | null {
  const v = str(fd, key).replace(",", ".");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
