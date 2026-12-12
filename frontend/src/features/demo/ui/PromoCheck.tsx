import { PROMOS, promoResult } from "../data";
import { rp, rpShort } from "../format";

export function PromoCheck({ compact = false }: { compact?: boolean }) {
  const list = compact ? PROMOS.slice(0, 2) : PROMOS;
  return (
    <ul className="flex flex-col divide-y divide-line">
      {list.map((p) => {
        const r = promoResult(p);
        const loss = r.delta < 0;
        return (
          <li key={p.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[14px] leading-5 text-fg">{p.name}</span>
              <span className={`lv-label shrink-0 rounded-[6px] px-2 py-0.5 ${loss ? "bg-void-3 text-fg shadow-[inset_0_0_0_1px_var(--color-accent)]" : "bg-void-3 text-fg-muted"}`}>
                {loss ? "Rugi" : "Untung"}
              </span>
            </div>
            <p className="lv-num mt-1 text-[13px] leading-[18px] text-fg-muted">
              {loss ? `${rpShort(Math.abs(r.delta))} lebih sedikit` : `${rpShort(r.delta)} lebih banyak`} dibanding tanpa promo
            </p>
            {!compact ? (
              <p className="lv-num mt-1 text-[12px] leading-4 text-fg-muted">
                {rp(p.promoPrice)} − HPP {rp(p.cogs)} = {rp(r.perUnit)} per transaksi · terjual {p.soldPromo} (sebelumnya {p.soldBefore})
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
