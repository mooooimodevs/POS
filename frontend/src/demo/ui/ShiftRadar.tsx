import { DAYS, SHIFTS, SHIFT_GAPS, cashGapMonthly } from "../data";
import { rp } from "../format";

const max = Math.max(...SHIFT_GAPS.flat().map(Math.abs));

export function ShiftRadar({ compact = false }: { compact?: boolean }) {
  return (
    <div>
      {!compact ? (
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[13px] leading-[18px] text-fg-muted">Rata-rata selisih kas per shift</p>
            <p className="lv-num mt-1 text-[22px] leading-7 text-fg">{rp(cashGapMonthly)}<span className="text-[13px] text-fg-muted"> kurang bulan ini</span></p>
          </div>
          <p className="max-w-[320px] text-[13px] leading-[18px] text-fg-muted">Pola untuk dicek bareng tim, bukan tuduhan. Selisih bisa dari kembalian, salah catat, atau uang keluar yang tidak dicatat.</p>
        </div>
      ) : null}
      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">Selisih kas rata-rata per shift dan hari, dalam ribu rupiah. Minus berarti kas kurang.</caption>
        <thead>
          <tr>
            <th scope="col" className="w-[52px]"><span className="sr-only">Shift</span></th>
            {DAYS.map((d) => (
              <th key={d} scope="col" className="lv-label pb-1 text-center font-normal text-fg-muted">{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SHIFTS.map((s, r) => (
            <tr key={s}>
              <th scope="row" className="lv-label pr-1 text-left font-normal text-fg-muted">{s}</th>
              {SHIFT_GAPS[r]!.map((v, c) => {
                const k = Math.abs(v) / max;
                const hot = k > 0.6;
                return (
                  <td
                    key={c}
                    className={`lv-num h-11 rounded-[6px] text-center text-[11px] leading-4 text-fg sm:text-[12px] ${hot ? "shadow-[inset_0_0_0_1.5px_var(--color-accent)]" : ""}`}
                    style={{ background: `color-mix(in oklab, var(--color-primary) ${Math.round(6 + k * 52)}%, var(--color-void-2))` }}
                  >
                    {v === 0 ? "0" : `−${Math.round(Math.abs(v) / 1000)}`}
                    {hot ? <span className="sr-only"> (tertinggi)</span> : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {!compact ? <p className="mt-3 text-[13px] leading-[18px] text-fg-muted">Kotak bergaris terang: selisih di atas 60% dari yang terbesar. Angka dalam ribu rupiah, minus berarti kas kurang.</p> : null}
    </div>
  );
}
