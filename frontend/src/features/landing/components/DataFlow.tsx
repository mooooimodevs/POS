import type { CSSProperties, ReactNode } from "react";
import { LEAKS } from "@/features/demo/data";
import { rpShort } from "@/features/demo/format";
import { ArusMark } from "./ArusLogo";

/*
  Hero diagram: the data an owner already has flows into Arus, and Arus
  answers with the biggest leak, shown as a chat reply.

  The floor is a plane tilted in 3D. Sources are raised icon tiles stuck to
  the floor; lines run straight with small corner radii into the Arus tile.
  Every 8 seconds a light runs along each line, the Arus tile lights up, and
  a reply bubble pops up above it: typing dots first, then the message. Once
  the message is in, the line from the source behind that leak turns orange
  (drawn from Arus back to the source) and the source tile is marked, so the
  reader sees where the threat comes from.

  CSS only. Under prefers-reduced-motion and the page-level pause
  ([data-motion="paused"]) the diagram stays in its finished state: Arus lit,
  reply visible, threat line orange.
*/

type Pt = [number, number];
type Source = { id: string; name: string; icon: ReactNode; at: Pt; route: Pt[] };
type Layout = { w: number; h: number; tilt: number; tile: number; hub: Pt; bubble: Pt; bubbleW: number; sources: Source[]; joints: Pt[] };

/* ---------- Icons: 24px grid, square caps, mitred joins ---------- */

const I = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" className="h-[52%] w-[52%]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
    {children}
  </svg>
);

const ICONS = {
  kasir: (
    <I>
      <path d="M5 3h14v18l-2.3-1.6L14.3 21 12 19.4 9.7 21l-2.4-1.6L5 21z" />
      <path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" />
    </I>
  ),
  excel: (
    <I>
      <rect x="3.5" y="4" width="17" height="16" />
      <path d="M3.5 9h17M3.5 14.5h17M9.5 4v16" />
    </I>
  ),
  qris: (
    <I>
      <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
      <path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 19h1.5M19 14v1.5" />
    </I>
  ),
  antar: (
    <I>
      <circle cx="6" cy="17" r="2.6" />
      <circle cx="18" cy="17" r="2.6" />
      <path d="M8.6 17h6.8l-2-6.5H9.5M13.4 10.5 15 7h2.5M18 14.4 16.6 10" />
      <path d="M3 8h5" />
    </I>
  ),
  nota: (
    <I>
      <path d="M3.5 7.5h4l1.5-2.5h6l1.5 2.5h4V19h-17z" />
      <circle cx="12" cy="13" r="3.4" />
    </I>
  ),
};

/* ---------- Layouts ---------- */

const DESKTOP: Layout = {
  w: 1200,
  h: 480,
  tilt: 46,
  tile: 68,
  hub: [600, 270],
  bubble: [600, 214],
  bubbleW: 360,
  joints: [
    [430, 270],
    [770, 270],
  ],
  sources: [
    { id: "kasir", name: "export CSV kasir", icon: ICONS.kasir, at: [160, 120], route: [[160, 120], [430, 120], [430, 270], [600, 270]] },
    { id: "excel", name: "Excel", icon: ICONS.excel, at: [160, 420], route: [[160, 420], [430, 420], [430, 270], [600, 270]] },
    { id: "nota", name: "foto nota (menyusul)", icon: ICONS.nota, at: [600, 440], route: [[600, 440], [600, 270]] },
    { id: "qris", name: "mutasi QRIS", icon: ICONS.qris, at: [1040, 120], route: [[1040, 120], [770, 120], [770, 270], [600, 270]] },
    { id: "antar", name: "laporan aplikasi pesan-antar", icon: ICONS.antar, at: [1040, 420], route: [[1040, 420], [770, 420], [770, 270], [600, 270]] },
  ],
};

const xs = [44, 112, 180, 248, 316];
const PHONE: Layout = {
  w: 360,
  h: 400,
  tilt: 38,
  tile: 46,
  hub: [180, 170],
  bubble: [180, 132],
  bubbleW: 270,
  joints: [[180, 270]],
  sources: (["kasir", "excel", "nota", "qris", "antar"] as const).map((id, i) => ({
    id,
    name: id,
    icon: ICONS[id],
    at: [xs[i]!, 360] as Pt,
    route: xs[i] === 180 ? [[180, 360], [180, 170]] : [[xs[i]!, 360], [xs[i]!, 270], [180, 270], [180, 170]],
  })),
};

/** Straight segments joined by small quadratic corners. */
function route(points: Pt[], r = 10) {
  let d = `M ${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i]!;
    const next = points[i + 1];
    if (!next) {
      d += ` L ${x} ${y}`;
      break;
    }
    const [px, py] = points[i - 1]!;
    const inLen = Math.hypot(x - px, y - py);
    const outLen = Math.hypot(next[0] - x, next[1] - y);
    const k = Math.min(r, inLen / 2, outLen / 2);
    const ax = x - ((x - px) / inLen) * k;
    const ay = y - ((y - py) / inLen) * k;
    const bx = x + ((next[0] - x) / outLen) * k;
    const by = y + ((next[1] - y) / outLen) * k;
    d += ` L ${ax} ${ay} Q ${x} ${y} ${bx} ${by}`;
  }
  return d;
}

const SOURCE_NAME: Record<string, string> = { kasir: "data kasir", excel: "catatan Excel", nota: "foto nota", qris: "mutasi QRIS", antar: "laporan pesan-antar" };

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

const top = LEAKS[0]!;
/** Which data source exposes each leak in the Mode Demo dataset. */
const LEAK_SOURCE: Record<string, string> = { kas: "kasir", komisi: "antar", promo: "kasir", porsi: "kasir", basi: "excel" };
const THREAT = LEAK_SOURCE[top.id] ?? "kasir";
const REPLY = {
  lead: `Bocor terbesar bulan ini: ${top.title.toLowerCase()}, ${rpShort(top.amount)} sebulan.`,
  action: `Saran: ${top.action}`,
};

function Bubble({ l }: { l: Layout }) {
  const style = { left: pct(l.bubble[0], l.w), top: pct(l.bubble[1], l.h), width: l.bubbleW, "--tilt": `${-l.tilt}deg` } as CSSProperties;
  return (
    <div className="lv-flow-bubble absolute" style={style}>
      <div className="rounded-[10px] bg-void p-3 text-left shadow-[inset_0_0_0_1px_var(--color-line-strong),0_12px_28px_-12px_rgba(11,18,32,0.28)] sm:p-4">
        <div className="flex items-center gap-2">
          <ArusMark size={20} />
          <span className="text-[13px] leading-4 font-semibold text-fg">Arus</span>
          <span className="lv-label ml-auto rounded-[4px] bg-void-3 px-1.5 text-[11px] text-fg-muted">Data contoh</span>
        </div>
        <div className="relative mt-2">
          <span className="lv-flow-typing absolute top-1 left-0 flex gap-1">
            <i className="h-1.5 w-1.5 rounded-[1px] bg-fg-muted" />
            <i className="h-1.5 w-1.5 rounded-[1px] bg-fg-muted" />
            <i className="h-1.5 w-1.5 rounded-[1px] bg-fg-muted" />
          </span>
          <div className="lv-flow-msg">
            <p className="text-[13px] leading-[19px] text-fg sm:text-[14px] sm:leading-5">
              {REPLY.lead} <span className="text-fg-muted">{REPLY.action}</span>
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-[12px] leading-4 font-medium text-loss">
              <span aria-hidden="true" className="h-2 w-2 bg-loss" />
              Sumber: {SOURCE_NAME[THREAT]}
            </p>
          </div>
        </div>
      </div>
      {/* Tail pointing down at the Arus tile. */}
      <span aria-hidden="true" className="mx-auto block h-3 w-px bg-[color:var(--color-line-strong)]" />
    </div>
  );
}

function Plane({ l, className }: { l: Layout; className: string }) {
  const at = ([x, y]: Pt): CSSProperties => ({ left: pct(x, l.w), top: pct(y, l.h) });
  const size = { width: l.tile, height: l.tile };
  return (
    <div className={`[perspective:1500px] ${className}`}>
      <div
        className="lv-flow relative mx-auto [transform-style:preserve-3d]"
        style={{ aspectRatio: `${l.w} / ${l.h}`, transform: `rotateX(${l.tilt}deg)`, transformOrigin: "50% 100%" }}
      >
        {/* Floor slab: its trapezoid outline is what reads as depth. */}
        <div className="absolute -inset-x-[3%] -inset-y-[6%] rounded-[8px] bg-[linear-gradient(180deg,var(--color-void)_0%,var(--color-void-2)_60%)] shadow-[inset_0_0_0_1px_var(--color-line)]" />

        <svg viewBox={`0 0 ${l.w} ${l.h}`} className="absolute inset-0 h-full w-full overflow-visible" fill="none">
          {l.sources.map((s) => (
            <path key={`base-${s.id}`} d={route(s.route)} className="stroke-[color:var(--color-chart-muted)] opacity-70" strokeWidth={2} strokeLinejoin="miter" />
          ))}
          {l.sources.map((s, i) => (
            <path key={`pulse-${s.id}`} d={route(s.route)} pathLength={1} className="lv-flow-pulse" strokeWidth={4} strokeLinecap="square" style={{ "--d": `${i * 0.1}s` } as CSSProperties} />
          ))}
          {l.sources
            .filter((s) => s.id === THREAT)
            .map((s) => (
              <path key={`threat-${s.id}`} d={route([...s.route].reverse())} pathLength={1} className="lv-flow-threat" strokeWidth={4} strokeLinecap="square" strokeLinejoin="miter" />
            ))}
          {l.joints.map(([x, y]) => (
            <rect key={`j-${x}-${y}`} x={x - 5} y={y - 5} width={10} height={10} className="fill-[color:var(--color-void)] stroke-[color:var(--color-chart-muted)]" strokeWidth={2} />
          ))}
        </svg>

        {l.sources.map((s) => (
          <span key={s.id} className={`lv-flow-tile absolute grid place-items-center rounded-[6px] text-fg ${s.id === THREAT ? "lv-flow-tile-threat" : ""}`} style={{ ...at(s.at), ...size }}>
            {s.icon}
            {s.id === THREAT ? <span className="lv-flow-alert absolute -top-2 -right-2 grid h-5 w-5 place-items-center rounded-[4px] bg-loss text-[12px] leading-none font-bold text-white">!</span> : null}
          </span>
        ))}

        <span className="lv-flow-tile lv-flow-hub absolute grid place-items-center rounded-[8px]" style={{ ...at(l.hub), width: l.tile * 1.25, height: l.tile * 1.25 }}>
          <ArusMark size={Math.round(l.tile * 0.75)} />
        </span>

        <Bubble l={l} />
      </div>
    </div>
  );
}

export function DataFlow({ className = "" }: { className?: string }) {
  return (
    <div className={`mx-auto max-w-[1240px] px-4 sm:px-6 ${className}`}>
      <p className="sr-only">
        Diagram: data dari {DESKTOP.sources.map((s) => s.name).join(", ")} mengalir ke Arus. Arus lalu membalas seperti pesan chat: {REPLY.lead} {REPLY.action} Jalur dari {SOURCE_NAME[THREAT]} ditandai oranye sebagai sumber masalahnya.
      </p>
      <div aria-hidden="true">
        <Plane l={DESKTOP} className="hidden md:-mt-[9%] md:block" />
        <Plane l={PHONE} className="mx-auto -mt-[2%] max-w-[400px] md:hidden" />
      </div>
    </div>
  );
}
