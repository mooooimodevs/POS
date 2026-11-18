import { PRODUCTION, STOCK } from "../data";
import { rpShort } from "../format";

const DAY_LABEL = ["Hari ini", "Besok", "2 hari lagi"];

export function WasteBoard({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "grid gap-5" : "grid gap-6 md:grid-cols-2"}>
      <section aria-label="Stok hampir basi">
        <p className="text-[13px] leading-[18px] text-fg-muted">Stok hampir basi</p>
        <ul className="mt-2 flex flex-col gap-1.5">
          {(compact ? STOCK.slice(0, 3) : STOCK).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 rounded-[10px] bg-void-3/60 px-3 py-2">
              <span className="min-w-0">
                <span className="block truncate text-[14px] leading-5 text-fg">{s.name}</span>
                <span className="lv-num block text-[12px] leading-4 text-fg-muted">sisa {s.left} · {rpShort(s.valueAtRisk)}</span>
              </span>
              <span className={`lv-label shrink-0 ${s.daysLeft === 0 ? "text-accent" : "text-fg-muted"}`}>{DAY_LABEL[s.daysLeft] ?? `${s.daysLeft} hari`}</span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Saran produksi besok">
        <p className="text-[13px] leading-[18px] text-fg-muted">Saran masak besok (Selasa)</p>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="lv-label text-fg-muted">
              <th scope="col" className="pb-1 font-normal">Menu</th>
              <th scope="col" className="pb-1 text-right font-normal">Saran</th>
              {!compact ? <th scope="col" className="pb-1 text-right font-normal">Biasanya laku</th> : null}
              <th scope="col" className="pb-1 text-right font-normal">Kemarin</th>
            </tr>
          </thead>
          <tbody>
            {PRODUCTION.map((p) => (
              <tr key={p.id} className="border-t border-line">
                <th scope="row" className="py-2 text-[14px] leading-5 font-normal text-fg">{p.menu}</th>
                <td className="lv-num py-2 text-right text-[14px] text-fg">{p.suggest}</td>
                {!compact ? <td className="lv-num py-2 text-right text-[14px] text-fg-muted">{p.avgSold}</td> : null}
                <td className="lv-num py-2 text-right text-[14px] text-fg-muted">{p.madeLast}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!compact ? <p className="mt-2 text-[13px] leading-[18px] text-fg-muted">Saran = rata-rata 4 Selasa terakhir ditambah sekitar 7% cadangan.</p> : null}
      </section>
    </div>
  );
}
