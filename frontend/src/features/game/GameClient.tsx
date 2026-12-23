"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Action, Engine, Hud, Item } from "./engine";
import type { Caption } from "./story";
import { QUALITIES, type Quality, savedQuality, saveQuality } from "./graphics";
import { lieDown, useUpright } from "./landscape";

const BAHAN: { item: Item; hint: string; locked?: string }[] = [
  { item: "Telur", hint: "Di padang rumput, utara dapur", locked: "Kalahkan slime hijau dan biru penjaganya" },
  { item: "Cabai", hint: "Di atas tebing timur. Dekati dinding untuk memanjat", locked: "Di atas tebing timur, panjat dindingnya. Dijaga slime merah dan coklat" },
  { item: "Bawang", hint: "Di pulau kecil. Berenang, atau melayang dari puncak", locked: "Di pulau kecil. Dijaga slime biru dan hijau" },
  { item: "Beras", hint: "Di kemah slime, barat dapur", locked: "Kalahkan tiga slime penjaga beras, barat dapur" },
  { item: "Kecap", hint: "Di puncak gunung, dijaga Raja Slime", locked: "Di puncak gunung. Kalahkan Raja Slime dan dua pengawalnya" },
];
const KEYS: [string, string][] = [
  ["W A S D", "Jalan, panjat, renang"],
  ["Mouse", "Lihat sekitar"],
  ["Klik / J", "Serang"],
  ["Spasi", "Lompat, tekan lagi di udara untuk melayang"],
  ["Shift", "Lari"],
  ["E / Q", "Jurus / ulti"],
  ["1 / 2 / 3 / 4", "Ganti karakter"],
  ["F", "Ambil dan masak"],
  ["Enter", "Lewati cerita"],
  ["Esc", "Jeda"],
];
const GRAPHICS: Record<Quality, { name: string; note: string }> = {
  super: { name: "Super rendah", note: "Resolusi paling kecil, tanpa bayangan, rumput jarang. Untuk perangkat lama." },
  rendah: { name: "Rendah", note: "Resolusi kecil, bayangan sederhana, rumput sedikit." },
  menengah: { name: "Menengah", note: "Resolusi penuh sampai Full HD, bayangan halus, rumput cukup lebat." },
  tinggi: { name: "Tinggi", note: "Resolusi paling tajam, semua rumput. Butuh kartu grafis kuat." },
};
/** Order matches `Hud.who`. Short labels fit the touch buttons. */
const HEROES = [
  { name: "Koki", skill: "Wok Api", burst: "Hujan Cabai", skillShort: "Api", burstShort: "Cabai", tint: "#d9480f", action: "hero1" },
  { name: "Candra", skill: "Sinar Bulan", burst: "Bulan Jatuh", skillShort: "Sinar", burstShort: "Bulan", tint: "#2f62c9", action: "hero2" },
  { name: "Kelam", skill: "Murka Kelam", burst: "Belah Cakrawala", skillShort: "Murka", burstShort: "Belah", tint: "#6d28d9", action: "hero3" },
  { name: "Pelita", skill: "Peri Penjaga", burst: "Sayap Fajar", skillShort: "Jaga", burstShort: "Fajar", tint: "#a16207", action: "hero4" },
] as const;
const EMPTY: Hud = { hp: [100, 100, 100, 100], frozen: [0, 0, 0, 0], out: [0, 0, 0, 0], poison: [0, 0, 0, 0], burn: [0, 0, 0, 0], slow: [0, 0, 0, 0], shield: [0, 0, 0, 0], aid: 0, who: 0, energy: 0, skill: 0, burst: 0, found: [], chapter: 0, target: "Telur", sealed: false, prompt: "", toast: "", bosses: [], won: 0 };
const PANEL = "rounded-lg bg-[#0b1220]/75 text-white";

/** Where to go when it is not an ingredient. */
const GOALS = {
  camp: ["Kembali ke dapur", "Masak semua bahan di kuali"],
  naga: ["Kalahkan Naga Es", "Rebut alat masak dan bahan di pulau es, barat laut"],
  ratu: ["Kalahkan Ratu Catur", "Rebut alat masak dan bahan di papan catur, tenggara"],
} as const;
const RECIPES = {
  nasi: { name: "Nasi Goreng", list: ["Telur", "Cabai", "Bawang", "Beras", "Kecap"], note: "Semua bahannya ada di pulau ini." },
  mie: { name: "Mie Ayam", list: ["Mie", "Ayam", "Sawi", "Daun bawang", "Kecap"], note: "Segera hadir" },
} as const;

type Phase = "loading" | "ready" | "play" | "pause" | "error";

export function GameClient() {
  const host = useRef<HTMLDivElement>(null);
  const numbers = useRef<HTMLDivElement>(null);
  const stamina = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [scene, setScene] = useState<Caption | null>(null);
  const [hud, setHud] = useState<Hud>(EMPTY);
  const [touch, setTouch] = useState(false);
  const [muted, setMuted] = useState(false);
  const [run, setRun] = useState(0);
  const [advised, setAdvised] = useState<Quality>("menengah");
  /** Null follows the advice, also when the engine lowers it. */
  const [chosen, setChosen] = useState<Quality | null>(null);
  const upright = useUpright();

  useEffect(() => {
    let gone = false;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    void (async () => {
      const saved = savedQuality();
      setTouch(coarse);
      setChosen(saved);
      try {
        const { createEngine } = await import("./engine");
        if (gone || !host.current || !numbers.current || !stamina.current || !marker.current || !map.current) return;
        const made = await createEngine({ host: host.current, numbers: numbers.current, stamina: stamina.current, marker: marker.current, map: map.current }, { touch: coarse, chosen: saved, onHud: setHud, onScene: setScene, onLost: () => setPhase("error"), onAdvice: setAdvised });
        if (gone) return made.dispose();
        engine.current = made;
        setPhase("ready");
      } catch {
        if (!gone) setPhase("error");
      }
    })();
    return () => {
      gone = true;
      engine.current?.dispose();
      engine.current = null;
    };
  }, [run]);

  useEffect(() => {
    engine.current?.setPaused(phase !== "play");
  }, [phase]);
  useEffect(() => {
    engine.current?.setMuted(muted);
  }, [muted, phase]);

  useEffect(() => {
    const pause = () => setPhase((p) => (p === "play" ? "pause" : p));
    const onLock = () => {
      if (!document.pointerLockElement) pause();
    };
    const onHide = () => {
      if (document.hidden) pause();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") pause();
    };
    document.addEventListener("pointerlockchange", onLock);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerlockchange", onLock);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const won = hud.won > 0;
  useEffect(() => {
    if (won && document.pointerLockElement) document.exitPointerLock();
  }, [won]);

  const pick = (q: Quality) => {
    // picking the advised tier means following the advice from now on
    const own = q === advised ? null : q;
    setChosen(own);
    saveQuality(own);
    engine.current?.setQuality(q, own === null);
  };
  const lock = () => {
    if (touch || !host.current) return;
    // Browsers may refuse the lock; dragging still turns the camera then.
    try {
      void Promise.resolve(host.current.requestPointerLock()).catch(() => {});
    } catch {}
  };
  const play = () => {
    setPhase("play");
    if (touch) void lieDown();
    lock();
  };
  const restart = () => {
    setHud(EMPTY);
    setScene(null);
    setPhase("loading");
    setRun((r) => r + 1);
  };

  const onDown = (e: PointerEvent) => {
    if (phase !== "play" || won) return;
    if (document.pointerLockElement) {
      if (e.button === 0) engine.current?.press("attack");
      return;
    }
    if (e.pointerType === "mouse") lock();
    if (drag.current) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (document.pointerLockElement) return void engine.current?.look(e.movementX, e.movementY);
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = (e.clientX - d.x) * 1.5;
    const dy = (e.clientY - d.y) * 1.5;
    if (upright) engine.current?.look(dy, -dx);
    else engine.current?.look(dx, dy);
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const onEnd = (e: PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const press = (action: Action) => engine.current?.press(action);
  const playing = phase === "play" && !won;
  const hero = HEROES[hud.who] ?? HEROES[0];
  const hp = hud.hp[hud.who] ?? 0;
  const shield = hud.shield[hud.who] ?? 0;
  const poison = hud.poison[hud.who] ?? 0;
  const burn = hud.burn[hud.who] ?? 0;
  const slow = hud.slow[hud.who] ?? 0;
  const place = hud.target in GOALS ? GOALS[hud.target as keyof typeof GOALS] : null;
  const goal = BAHAN.find((b) => b.item === hud.target);

  const actions = (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <button type="button" disabled={phase === "loading"} onClick={won || phase === "error" ? restart : play} className="min-h-12 rounded-lg bg-[#2557e6] px-6 text-[16px] font-semibold hover:bg-[#1f4acb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:bg-white/20">
        {phase === "loading" ? "Memuat pulau" : won ? "Main lagi" : phase === "error" ? "Coba lagi" : phase === "pause" ? "Lanjut" : "Mulai main"}
      </button>
      {(phase === "ready" || phase === "pause") && !won && (
        <button type="button" aria-pressed={muted} onClick={() => setMuted((m) => !m)} className="min-h-12 rounded-lg border border-white/35 px-4 text-[15px] font-semibold hover:bg-white/10">
          {muted ? "Suara mati" : "Suara nyala"}
        </button>
      )}
      {phase === "pause" && !won && (
        <button type="button" onClick={restart} className="min-h-12 px-2 text-[15px] underline underline-offset-4">
          Ulangi dari awal
        </button>
      )}
    </div>
  );

  return (
    <main
      className={`fixed touch-none overflow-hidden bg-[#7cc4ee] text-white select-none ${
        upright
          ? "top-0 left-full h-dvw w-dvh origin-top-left rotate-90 [--b:env(safe-area-inset-left)] [--l:env(safe-area-inset-top)] [--r:env(safe-area-inset-bottom)] [--t:env(safe-area-inset-right)]"
          : "inset-0 [--b:env(safe-area-inset-bottom)] [--l:env(safe-area-inset-left)] [--r:env(safe-area-inset-right)] [--t:env(safe-area-inset-top)]"
      }`}
    >
      <h1 className="sr-only">Pulau Rempah</h1>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd} onContextMenu={(e) => e.preventDefault()} />

      <div className={`pointer-events-none absolute inset-0 data-ult:[&>*:not(:first-child)]:opacity-0! ${playing && !scene ? "" : "invisible"}`}>
        <div ref={numbers} className="absolute inset-0 overflow-hidden" />
        <div className={`absolute inset-0 transition-opacity duration-300 ${(hud.frozen[hud.who] ?? 0) > 0 ? "" : "opacity-0"}`} style={{ background: "radial-gradient(ellipse at center, transparent 45%, rgba(190,232,255,.55) 78%, rgba(235,249,255,.95) 100%)" }} />
        <div className={`absolute inset-0 transition-opacity duration-300 ${poison ? "" : "opacity-0"}`} style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(92,150,20,.55) 100%)" }} />
        <div className={`absolute inset-0 transition-opacity duration-300 ${burn ? "" : "opacity-0"}`} style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(240,80,10,.55) 100%)" }} />
        <div ref={marker} className="absolute top-0 left-0 flex flex-col items-center gap-1 text-[13px] font-semibold opacity-0">
          <span className="size-3 rotate-45 border-2 border-white bg-[#f0a020]" />
          <span className="rounded bg-[#0b1220]/75 px-1.5 tabular-nums" />
        </div>
        <div
          ref={stamina}
          className="absolute top-0 left-0 size-9 rounded-full opacity-0 transition-opacity"
          style={{ background: "conic-gradient(var(--c) calc(var(--s) * 1%), rgba(11,18,32,.55) 0)", mask: "radial-gradient(circle, transparent 11px, #000 12px)" }}
        />

        <div className={`absolute top-[max(12px,var(--t))] flex items-start ${touch ? "left-[max(12px,var(--l))] gap-2" : "left-5 gap-3"}`}>
          <div className={touch ? "w-20" : "w-[132px]"}>
            <canvas ref={map} width={220} height={220} className="aspect-square w-full rounded-full border-2 border-white/90" aria-label="Peta sekitar" />
          </div>
          <div className={`${PANEL} px-3 py-2 ${touch ? "max-w-[176px]" : "max-w-[270px]"}`}>
            <p className="text-[14px] leading-5 font-semibold">{place ? place[0] : `Cari ${hud.target.toLowerCase()}`}</p>
            <p className="text-[13px] leading-[18px] text-white/80">{place ? place[1] : hud.sealed ? goal?.locked : goal?.hint}</p>
            {hud.chapter === 0 && <ul className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[13px]">
              {BAHAN.map(({ item }) => {
                const have = hud.found.includes(item);
                return (
                  <li key={item} className={have ? "font-semibold text-[#ffd27a]" : "text-white/70"}>
                    {item}
                    <span className="sr-only">{have ? " sudah didapat" : " belum didapat"}</span>
                  </li>
                );
              })}
            </ul>}
          </div>
        </div>

        {hud.bosses.length > 0 && (
          <div className={`absolute space-y-2 text-center ${touch ? "top-[124px] left-1/2 w-[34%] -translate-x-1/2" : "top-6 right-[168px] left-[446px] xl:right-auto xl:left-1/2 xl:w-[400px] xl:-translate-x-1/2"}`}>
            {hud.bosses.map((b, i) => (
              <div key={i}>
                <p className="text-[15px] font-semibold [text-shadow:0_0_2px_#0b1220,0_0_4px_#0b1220,0_1px_6px_#0b1220]">{b.name}</p>
                <div className="relative mt-1 h-2 overflow-hidden rounded bg-[#0b1220]/70">
                  <div className="h-full bg-[#ff5a4d]" style={{ width: `${b.hp * 100}%` }} />
                  <div className="absolute inset-y-0 left-0 bg-[#8fdcff]" style={{ width: `${b.shield * b.hp * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        <p role="status" className={`absolute left-1/2 w-max -translate-x-1/2 ${touch ? "top-[46%] max-w-[46%]" : "top-[27%] max-w-[86vw]"} text-center transition-opacity ${hud.toast ? `${PANEL} px-4 py-2 text-[15px] font-semibold` : "opacity-0"}`}>
          {hud.toast}
        </p>

        <div className={`absolute left-1/2 -translate-x-1/2 ${touch ? "bottom-[max(10px,var(--b))] w-[32%]" : "bottom-4 w-[min(320px,36vw)]"}`}>
          <Health hp={hp} shield={shield} poison={poison} burn={burn} slow={slow} />
        </div>

        {hud.prompt && (
          <button type="button" onClick={() => press("use")} className={`${PANEL} pointer-events-auto absolute flex min-h-11 items-center gap-2 px-4 text-[15px] font-semibold ${touch ? "top-[62%] left-1/2 -translate-x-1/2" : "top-[56%] left-[60%]"}`}>
            {!touch && <kbd className="rounded bg-white px-1.5 text-[13px] text-[#0b1220]">F</kbd>}
            {hud.prompt}
          </button>
        )}

        {touch ? (
          <>
            <Joystick upright={upright} onChange={(x, y) => engine.current?.stick(x, y)} />
            <div className="absolute right-[max(16px,var(--r))] bottom-[max(16px,var(--b))] grid grid-cols-2 items-end justify-items-end gap-2.5">
              <Skill label={hero.burstShort} tint={hero.tint} wait={hud.burst} fill={hud.energy} onPress={() => press("burst")} />
              <Skill label={hero.skillShort} tint={hero.tint} wait={hud.skill} fill={100} onPress={() => press("skill")} />
              <Pad onPress={() => press("jump")} className="size-16 bg-[#0b1220]/65">Lompat</Pad>
              <Pad onPress={() => press("attack")} className="size-20 bg-[#c2410c]">Serang</Pad>
            </div>
          </>
        ) : (
          <div className="absolute right-5 bottom-5 flex gap-3">
            <Skill label={hero.skill} tint={hero.tint} hotkey="E" wait={hud.skill} fill={100} onPress={() => press("skill")} />
            <Skill label={hero.burst} tint={hero.tint} hotkey="Q" wait={hud.burst} fill={hud.energy} onPress={() => press("burst")} />
          </div>
        )}
        <button type="button" onClick={() => setPhase("pause")} className={`${PANEL} pointer-events-auto absolute top-[max(12px,var(--t))] min-h-11 px-3 text-[14px] font-semibold ${touch ? "right-[max(12px,var(--r))]" : "right-5"}`}>
          Jeda
        </button>
        <div role="group" aria-label="Karakter" className={`absolute ${touch ? "top-[max(12px,var(--t))] right-[calc(max(12px,var(--r))+64px)] grid grid-cols-2 gap-1.5" : "top-[calc(max(12px,var(--t))+56px)] right-5 flex flex-col items-stretch gap-1.5"}`}>
          {HEROES.map((h, i) => {
            const on = hud.who === i;
            const life = hud.hp[i] ?? 0;
            const note = life <= 0 ? "Pingsan" : hud.frozen[i] ? `Beku ${hud.frozen[i]}` : hud.out[i] ? `Kembali ${hud.out[i]}` : h.action === "hero4" && hud.aid ? `Menjaga ${hud.aid}` : "";
            return (
              <button
                key={h.name}
                type="button"
                aria-pressed={on}
                onPointerDown={() => press(h.action)}
                onClick={(e) => {
                  if (e.detail === 0) press(h.action);
                }}
                className={`pointer-events-auto relative flex min-h-11 touch-none items-center overflow-hidden rounded-lg border-2 text-[14px] ${touch ? "w-[106px] gap-1.5 px-1.5" : "w-[128px] gap-2 px-3"} font-semibold ${on ? "border-white bg-[#0b1220]/90 text-white" : "border-transparent bg-[#0b1220]/60 text-white/80"}`}
              >
                <span className="grid size-6 place-items-center rounded text-[13px] text-white tabular-nums" style={{ background: h.tint }}>
                  {i + 1}
                </span>
                <span className={note ? "text-[13px] text-white/75" : ""}>{note || h.name}</span>
                {note && <span className="sr-only">{h.name}</span>}
                <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                  <span className={`block h-full ${life > 30 ? "bg-[#7ed957]" : "bg-[#ff5a4d]"}`} style={{ width: `${life}%` }} />
                  <span className="absolute inset-y-0 left-0 bg-[#ffd34d]" style={{ width: `${hud.shield[i] ?? 0}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {scene && playing && <Story scene={scene} touch={touch} onSkip={() => engine.current?.skip()} />}

      {!playing && (
        <div className="absolute inset-0 flex touch-auto overflow-y-auto bg-[#0b1220]/45 p-4">
          <div className={`m-auto w-full rounded-xl bg-[#0b1220]/92 ${touch ? "max-w-[620px] p-5" : "max-w-[500px] p-8"}`}>
            <h2 className="text-[34px] leading-[1.1] font-bold" style={{ fontFamily: "var(--font-outfit)" }}>
              {won ? "Nasi goreng siap" : phase === "pause" ? "Jeda" : phase === "error" ? "Game tidak bisa dibuka" : "Pulau Rempah"}
            </h2>
            <p className="mt-2 text-[16px] leading-6 text-white/85">
              {won
                ? `Naga Es dan Ratu Catur kalah, dan masakan pertama matang dalam ${Math.floor(hud.won / 60)} menit ${hud.won % 60} detik. Resep berikutnya, mie ayam, segera hadir.`
                : phase === "error"
                  ? "Perangkat atau koneksi ini gagal memuat grafis 3D. Coba lagi, atau pakai browser lain."
                  : "Koki, Candra, Kelam, dan Pelita jatuh dari angkasa dengan satu misi: membuat semua kuliner yang enak. Yang pertama nasi goreng."}
            </p>
            {/* a phone lying down is short: the button comes before the reading */}
            {touch && actions}
            {(phase === "ready" || phase === "pause") && !won && (
              touch ? (
                <p className="mt-4 text-[15px] leading-6 text-white/85">Geser tuas kiri untuk bergerak, dorong penuh untuk lari. Geser layar kanan untuk melihat. Tekan Lompat dua kali untuk melayang.</p>
              ) : (
                <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
                  {KEYS.map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="font-semibold">{k}</dt>
                      <dd className="text-white/85">{v}</dd>
                    </div>
                  ))}
                </dl>
              )
            )}
            {(phase === "ready" || phase === "pause") && !won && <Graphics value={chosen ?? advised} advised={advised} onPick={pick} />}
            {!touch && actions}
          </div>
        </div>
      )}
    </main>
  );
}

/** Bars, the spoken line and the recipe over a cutscene. */
function Story({ scene, touch, onSkip }: { scene: Caption; touch: boolean; onSkip: () => void }) {
  const recipe = scene.card ? RECIPES[scene.card] : null;
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className={`absolute inset-x-0 top-0 bg-[#05070d] ${touch ? "h-[7%]" : "h-[9%]"}`} />
      <div className={`absolute inset-x-0 bottom-0 bg-[#05070d] ${touch ? "h-[7%]" : "h-[9%]"}`} />
      <div aria-live="polite" className={`absolute flex justify-center text-center ${touch ? `bottom-[10%] ${recipe ? "right-3 left-[calc(max(16px,var(--l))+202px)]" : "inset-x-[18%]"}` : "inset-x-[15%] bottom-[12%]"}`}>
        {scene.text && (
          <p className={`rounded-lg bg-[#0b1220]/85 px-5 py-3 font-medium text-balance ${touch ? "text-[15px] leading-5" : "text-[20px] leading-7"}`}>
            {scene.who && <span className={`block font-bold text-[#ffd27a] ${touch ? "text-[14px]" : "text-[16px]"}`}>{scene.who}</span>}
            {scene.text}
          </p>
        )}
      </div>
      {recipe && (
        <section className={`absolute rounded-lg bg-[#f7e8c2] text-[#3b2413] ${touch ? "top-[11%] left-[max(16px,var(--l))] w-[190px] px-4 py-3" : "top-[17%] left-[7%] w-[270px] px-6 py-5"}`}>
          <h2 className={`leading-tight font-bold ${touch ? "text-[19px]" : "text-[27px]"}`} style={{ fontFamily: "var(--font-outfit)" }}>
            Resep {recipe.name}
          </h2>
          <ul className={`mt-2 list-disc pl-5 ${touch ? "text-[14px] leading-5" : "text-[17px] leading-7"}`}>
            {recipe.list.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <p className={`mt-2 font-semibold ${touch ? "text-[13px] leading-[18px]" : "text-[15px] leading-5"} ${scene.card === "mie" ? "w-max rounded bg-[#a3270f] px-2.5 py-1 text-white" : ""}`}>{recipe.note}</p>
        </section>
      )}
      <button type="button" onClick={onSkip} className={`pointer-events-auto absolute top-[max(12px,var(--t))] min-h-11 rounded-lg bg-[#0b1220]/85 px-4 text-[14px] font-semibold ${touch ? "right-[max(12px,var(--r))]" : "right-5"}`}>
        Lewati{!touch && <kbd className="ml-2 rounded bg-white px-1.5 text-[13px] text-[#0b1220]">Enter</kbd>}
      </button>
    </div>
  );
}

function Graphics({ value, advised, onPick }: { value: Quality; advised: Quality; onPick: (q: Quality) => void }) {
  return (
    <fieldset className="mt-5">
      <legend className="text-[15px] font-semibold">Kualitas grafis</legend>
      <div className="mt-2 grid grid-cols-4 gap-1 rounded-lg bg-white/10 p-1">
        {QUALITIES.map((q) => (
          <label key={q} className="flex min-h-12 flex-col items-center justify-center rounded-md px-1 text-center text-[14px] leading-[18px] font-semibold text-white/85 hover:bg-white/10 has-checked:bg-white has-checked:text-[#0b1220] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white">
            <input type="radio" name="grafis" value={q} checked={value === q} onChange={() => onPick(q)} className="sr-only" />
            {GRAPHICS[q].name}
            {q === advised && <span className="text-[12px] leading-4 font-normal">Disarankan</span>}
          </label>
        ))}
      </div>
      <p className="mt-2 text-[14px] leading-5 text-white/80">{GRAPHICS[value].note}</p>
    </fieldset>
  );
}

function Health({ hp, shield, poison, burn, slow }: { hp: number; shield: number; poison: number; burn: number; slow: number }) {
  return (
    <>
      <div className="relative h-3 overflow-hidden rounded border border-white/80 bg-[#0b1220]/80" role="meter" aria-label="Darah" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hp}>
        <div className={`h-full transition-[width] ${hp > 30 ? "bg-[#7ed957]" : "bg-[#ff5a4d]"}`} style={{ width: `${hp}%` }} />
        <div className="absolute inset-y-0 left-0 bg-[#ffd34d] transition-[width]" style={{ width: `${shield}%` }} />
      </div>
      <p className="mt-0.5 text-center text-[13px] font-semibold tabular-nums [text-shadow:0_1px_3px_#0b1220]">{hp} / 100{shield > 0 && <span className="text-[#ffe08a]"> +{shield} perisai</span>}
        {poison > 0 && <span className="text-[#c8f56a]"> Racun {poison}</span>}
        {slow > 0 && <span className="text-[#a9e4ff]"> Lambat {slow * 5}%</span>}
        {burn > 0 && <span className="text-[#ffb27a]"> Terbakar {burn}</span>}
      </p>
    </>
  );
}

function Pad({ onPress, className, children }: { onPress: () => void; className: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onPointerDown={onPress}
      onClick={(e) => {
        // keyboard and assistive tech send a click without a pointer
        if (e.detail === 0) onPress();
      }}
      className={`pointer-events-auto touch-none rounded-full border-2 border-white/70 text-[14px] font-semibold active:scale-95 ${className}`}
    >
      {children}
    </button>
  );
}

function Skill({ label, tint, hotkey, wait, fill, onPress }: { label: string; tint: string; hotkey?: string; wait: number; fill: number; onPress: () => void }) {
  const ready = wait === 0 && fill >= 100;
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        aria-label={label}
        onPointerDown={onPress}
        className={`pointer-events-auto relative size-16 touch-none overflow-hidden rounded-full border-2 bg-[#0b1220]/75 text-[17px] font-bold ${ready ? "border-[#ffb52e]" : "border-white/40"}`}
      >
        <span className="absolute inset-x-0 bottom-0" style={{ height: `${wait ? 0 : fill}%`, background: tint }} />
        <span className="relative tabular-nums">{wait || hotkey || label}</span>
      </button>
      {hotkey && <span className="text-[13px] font-semibold [text-shadow:0_1px_3px_#0b1220]">{label}</span>}
    </div>
  );
}

function Joystick({ upright, onChange }: { upright: boolean; onChange: (x: number, y: number) => void }) {
  const knob = useRef<HTMLSpanElement>(null);
  const id = useRef<number | null>(null);
  const set = (x: number, y: number) => {
    if (knob.current) knob.current.style.transform = `translate(${x * 40}px, ${-y * 40}px)`;
    onChange(x, y);
  };
  const move = (e: PointerEvent) => {
    if (id.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const right = (e.clientX - box.left - box.width / 2) / 46;
    const down = (e.clientY - box.top - box.height / 2) / 46;
    const [x, y] = upright ? [down, right] : [right, -down];
    const len = Math.max(1, Math.hypot(x, y));
    set(x / len, y / len);
  };
  const end = (e: PointerEvent) => {
    if (id.current !== e.pointerId) return;
    id.current = null;
    set(0, 0);
  };
  return (
    <div
      className="pointer-events-auto absolute bottom-[max(20px,var(--b))] left-[max(20px,var(--l))] flex size-32 touch-none items-center justify-center rounded-full border-2 border-white/60 bg-[#0b1220]/35"
      onPointerDown={(e) => {
        id.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span ref={knob} className="size-14 rounded-full bg-white/85" />
    </div>
  );
}
