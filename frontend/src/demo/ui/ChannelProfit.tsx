import { CHANNELS, channelProfit } from "../data";
import { pct, rpShort } from "../format";

const maxRevenue = Math.max(...CHANNELS.map((c) => c.revenue));

export function ChannelProfit({ compact = false }: { compact?: boolean }) {
  const rows = CHANNELS.map((c) => ({ c, ...channelProfit(c) })).sort((a, b) => a.margin - b.margin);
  return (
    <div>
      <ul className="flex flex-col gap-4">
        {rows.map(({ c, cogs, fee, profit, margin }) => (
          <li key={c.id}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-[14px] leading-5 text-fg">{c.name}</span>
              <span className="lv-num shrink-0 text-[13px] leading-[18px] text-fg-muted">
                untung <span className="text-fg">{pct(margin)}</span>
              </span>
            </div>
            <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-void-3" style={{ width: `${(c.revenue / maxRevenue) * 100}%` }} aria-hidden="true">
              <span className="h-full bg-fg-faint" style={{ width: `${(cogs / c.revenue) * 100}%` }} />
              {fee > 0 ? <span className="h-full bg-accent" style={{ width: `${(fee / c.revenue) * 100}%` }} /> : null}
              <span className="h-full bg-primary" style={{ width: `${(profit / c.revenue) * 100}%` }} />
            </div>
            {!compact ? (
              <p className="lv-num mt-1.5 text-[12px] leading-4 text-fg-muted">
                omzet {rpShort(c.revenue)} · HPP {rpShort(cogs)} · {c.feeLabel}
                {fee > 0 ? ` ${rpShort(fee)}` : ""} · untung {rpShort(profit)}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <ul className="lv-label mt-5 flex flex-wrap gap-x-4 gap-y-1 text-fg-muted">
        <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-fg-faint" aria-hidden="true" />HPP</li>
        <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />Biaya channel</li>
        <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />Untung kotor</li>
      </ul>
    </div>
  );
}
