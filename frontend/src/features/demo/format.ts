const nf = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** Rp99.000 */
export function rp(n: number): string {
  const sign = n < 0 ? "−" : "";
  return `${sign}Rp${nf.format(Math.abs(Math.round(n)))}`;
}

/** Rp4,7 jt / Rp600 rb */
export function rpShort(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1_000_000) {
    const v = a / 1_000_000;
    return `${sign}Rp${v.toLocaleString("id-ID", { maximumFractionDigits: v >= 10 ? 0 : 1 })} jt`;
  }
  if (a >= 1_000) return `${sign}Rp${nf.format(Math.round(a / 1_000))} rb`;
  return `${sign}Rp${nf.format(a)}`;
}

export function pct(n: number, digits = 0): string {
  return `${(n * 100).toLocaleString("id-ID", { maximumFractionDigits: digits })}%`;
}
