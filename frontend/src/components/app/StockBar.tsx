import { qty } from "@/lib/format";
import type { StockPosition } from "@/lib/types";

type Props = Pick<StockPosition, "di_gudang" | "dalam_proses" | "dalam_pengiriman" | "stok_minimum" | "satuan_dasar">;

/**
 * On hand, in purchasing and in transit as one bar, with the minimum as a tick.
 * Decorative for screen readers: the same numbers are always printed next to it.
 */
export function StockBar({ di_gudang, dalam_proses, dalam_pengiriman, stok_minimum, satuan_dasar }: Props) {
  const total = di_gudang + dalam_proses + dalam_pengiriman;
  const scale = Math.max(total, stok_minimum, 1) * 1.1;
  const pct = (v: number) => `${(Math.max(v, 0) / scale) * 100}%`;
  const short = di_gudang < stok_minimum;

  return (
    <div className="ar-stockbar" data-short={short || undefined} aria-hidden="true"
      title={`Di gudang ${qty(di_gudang, satuan_dasar)} · minimum ${qty(stok_minimum, satuan_dasar)}`}>
      <span className="ar-stockbar-gudang" style={{ width: pct(di_gudang) }} />
      <span className="ar-stockbar-proses" style={{ width: pct(dalam_proses) }} />
      <span className="ar-stockbar-kirim" style={{ width: pct(dalam_pengiriman) }} />
      {stok_minimum > 0 && <span className="ar-stockbar-min" style={{ left: pct(stok_minimum) }} />}
    </div>
  );
}

export function StockLegend() {
  return (
    <p className="ar-legend" aria-hidden="true">
      <span><i className="ar-stockbar-gudang" />Di gudang</span>
      <span><i className="ar-stockbar-proses" />Dalam proses</span>
      <span><i className="ar-stockbar-kirim" />Dalam pengiriman</span>
      <span><i className="ar-stockbar-min-key" />Minimum</span>
    </p>
  );
}
