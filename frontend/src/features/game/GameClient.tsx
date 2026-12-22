"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Action, Engine, Hud, Item } from "./engine";

const BAHAN: { item: Item; hint: string; locked?: string }[] = [
  { item: "Telur", hint: "Di padang rumput, utara dapur" },
  { item: "Cabai", hint: "Di atas tebing timur. Dekati dinding untuk memanjat" },
  { item: "Bawang", hint: "Di pulau kecil. Berenang, atau melayang dari puncak" },
  { item: "Beras", hint: "Di kemah slime, barat dapur", locked: "Kalahkan tiga slime penjaga beras" },
  { item: "Kecap", hint: "Di puncak gunung, dijaga Raja Slime", locked: "Kalahkan Raja Slime" },
];
const KEYS: [string, string][] = [
  ["W A S D", "Jalan, panjat, renang"],
  ["Mouse", "Lihat sekitar"],
  ["Klik / J", "Serang"],
  ["Spasi", "Lompat, tekan lagi di udara untuk melayang"],
  ["Shift", "Lari"],
  ["E / Q", "Jurus / ulti"],
  ["1 / 2 / 3", "Ganti karakter"],
  ["F", "Ambil dan masak"],
  ["Esc", "Jeda"],
];
/** Order matches `Hud.who`. Short labels fit the touch buttons. */
const HEROES = [
  { name: "Koki", skill: "Wok Api", burst: "Hujan Cabai", skillShort: "Api", burstShort: "Cabai", tint: "#d9480f", action: "hero1" },
  { name: "Candra", skill: "Sinar Bulan", burst: "Bulan Jatuh", skillShort: "Sinar", burstShort: "Bulan", tint: "#2f62c9", action: "hero2" },
  { name: "Kelam", skill: "Murka Kelam", burst: "Belah Cakrawala", skillShort: "Murka", burstShort: "Belah", tint: "#6d28d9", action: "hero3" },
] as const;
const EMPTY: Hud = { hp: [100, 100, 100], frozen: [0, 0, 0], out: [0, 0, 0], who: 0, energy: 0, skill: 0, burst: 0, found: [], target: "Telur", sealed: false, prompt: "", toast: "", boss: 0, bossName: "", won: 0 };
const PANEL = "rounded-lg bg-[#0b1220]/75 text-white";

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
  const [hud, setHud] = useState<Hud>(EMPTY);
  const [touch, setTouch] = useState(false);
  const [muted, setMuted] = useState(false);
  const [run, setRun] = useState(0);

  useEffect(() => {
    let gone = false;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    void (async () => {
      setTouch(coarse);
      try {
        const { createEngine } = await import("./engine");
        if (gone || !host.current || !numbers.current || !stamina.current || !marker.current || !map.current) return;
        const made = await createEngine({ host: host.current, numbers: numbers.current, stamina: stamina.current, marker: marker.current, map: map.current }, coarse, setHud, () => setPhase("error"));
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

  const lock = () => {
    if (touch || !host.current) return;
    // Browsers may refuse the lock; dragging still turns the camera then.
    try {
      void Promise.resolve(host.current.requestPointerLock()).catch(() => {});
    } catch {}
  };
  const play = () => {
    setPhase("play");
    lock();
  };
  const restart = () => {
    setHud(EMPTY);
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
    engine.current?.look((e.clientX - d.x) * 1.5, (e.clientY - d.y) * 1.5);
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
  const goal = BAHAN.find((b) => b.item === hud.target);

  return (
    <main className="fixed inset-0 touch-none overflow-hidden bg-[#7cc4ee] text-white select-none">
      <h1 className="sr-only">Pulau Rempah</h1>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd} onContextMenu={(e) => e.preventDefault()} />

      <div className={`pointer-events-none absolute inset-0 data-ult:[&>*:not(:first-child)]:opacity-0! ${playing ? "" : "invisible"}`}>
        <div ref={numbers} className="absolute inset-0 overflow-hidden" />
        <div className={`absolute inset-0 transition-opacity duration-300 ${(hud.frozen[hud.who] ?? 0) > 0 ? "" : "opacity-0"}`} style={{ background: "radial-gradient(ellipse at center, transparent 45%, rgba(190,232,255,.55) 78%, rgba(235,249,255,.95) 100%)" }} />
        <div ref={marker} className="absolute top-0 left-0 flex flex-col items-center gap-1 text-[13px] font-semibold opacity-0">
          <span className="size-3 rotate-45 border-2 border-white bg-[#f0a020]" />
          <span className="rounded bg-[#0b1220]/75 px-1.5 tabular-nums" />
        </div>
        <div
          ref={stamina}
          className="absolute top-0 left-0 size-9 rounded-full opacity-0 transition-opacity"
          style={{ background: "conic-gradient(var(--c) calc(var(--s) * 1%), rgba(11,18,32,.55) 0)", mask: "radial-gradient(circle, transparent 11px, #000 12px)" }}
        />

        <div className="absolute top-[max(12px,env(safe-area-inset-top))] left-3 flex items-start gap-3 md:left-5">
          <div className="w-[84px] md:w-[132px]">
            <canvas ref={map} width={220} height={220} className="aspect-square w-full rounded-full border-2 border-white/90" aria-label="Peta sekitar" />
            {touch && (
              <div className="mt-2">
                <Health hp={hp} />
              </div>
            )}
          </div>
          <div className={`${PANEL} max-w-[190px] px-3 py-2 md:max-w-[270px]`}>
            <p className="text-[14px] leading-5 font-semibold">{hud.target === "camp" ? "Kembali ke dapur" : `Cari ${hud.target.toLowerCase()}`}</p>
            <p className="text-[13px] leading-[18px] text-white/80">{hud.target === "camp" ? "Masak semua bahan di kuali" : hud.sealed ? goal?.locked : goal?.hint}</p>
            <ul className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[13px]">
              {BAHAN.map(({ item }) => {
                const have = hud.found.includes(item);
                return (
                  <li key={item} className={have ? "font-semibold text-[#ffd27a]" : "text-white/70"}>
                    {item}
                    <span className="sr-only">{have ? " sudah didapat" : " belum didapat"}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {hud.boss > 0 && (
          <div className="absolute top-36 left-3 w-[calc(100vw-168px)] text-center md:top-6 md:left-1/2 md:w-[min(420px,70vw)] md:-translate-x-1/2">
            <p className="text-[15px] font-semibold [text-shadow:0_1px_3px_#0b1220]">{hud.bossName}</p>
            <div className="mt-1 h-2 overflow-hidden rounded bg-[#0b1220]/70">
              <div className="h-full bg-[#ff5a4d]" style={{ width: `${hud.boss * 100}%` }} />
            </div>
          </div>
        )}

        <p role="status" className={`absolute top-[304px] left-1/2 w-max max-w-[86vw] md:top-[27%] -translate-x-1/2 text-center transition-opacity ${hud.toast ? `${PANEL} px-4 py-2 text-[15px] font-semibold` : "opacity-0"}`}>
          {hud.toast}
        </p>

        {!touch && (
          <div className="absolute bottom-4 left-1/2 w-[min(320px,36vw)] -translate-x-1/2">
            <Health hp={hp} />
          </div>
        )}

        {hud.prompt && (
          <button type="button" onClick={() => press("use")} className={`${PANEL} pointer-events-auto absolute top-[56%] left-1/2 flex min-h-11 -translate-x-1/2 items-center gap-2 px-4 text-[15px] font-semibold md:left-[60%] md:translate-x-0`}>
            {!touch && <kbd className="rounded bg-white px-1.5 text-[13px] text-[#0b1220]">F</kbd>}
            {hud.prompt}
          </button>
        )}

        {touch ? (
          <>
            <Joystick onChange={(x, y) => engine.current?.stick(x, y)} />
            <div className="absolute right-4 bottom-[max(28px,env(safe-area-inset-bottom))] grid grid-cols-2 items-end justify-items-end gap-2.5">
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
        <button type="button" onClick={() => setPhase("pause")} className={`${PANEL} pointer-events-auto absolute top-[max(12px,env(safe-area-inset-top))] right-3 min-h-11 px-3 text-[14px] font-semibold md:right-5`}>
          Jeda
        </button>
        <div role="group" aria-label="Karakter" className="absolute top-[calc(max(12px,env(safe-area-inset-top))+132px)] right-3 flex flex-col items-stretch gap-1.5 md:top-[calc(max(12px,env(safe-area-inset-top))+56px)] md:right-5">
          {HEROES.map((h, i) => {
            const on = hud.who === i;
            const life = hud.hp[i] ?? 0;
            const note = life <= 0 ? "Pingsan" : hud.frozen[i] ? `Beku ${hud.frozen[i]}` : hud.out[i] ? `Kembali ${hud.out[i]}` : "";
            return (
              <button
                key={h.name}
                type="button"
                aria-pressed={on}
                onPointerDown={() => press(h.action)}
                onClick={(e) => {
                  if (e.detail === 0) press(h.action);
                }}
                className={`pointer-events-auto relative flex min-h-11 w-[128px] touch-none items-center overflow-hidden gap-2 rounded-lg border-2 px-3 text-[14px] font-semibold ${on ? "border-white bg-[#0b1220]/90 text-white" : "border-transparent bg-[#0b1220]/60 text-white/80"}`}
              >
                <span className="grid size-6 place-items-center rounded text-[13px] text-white tabular-nums" style={{ background: h.tint }}>
                  {i + 1}
                </span>
                <span className={note ? "text-[13px] text-white/75" : ""}>{note || h.name}</span>
                {note && <span className="sr-only">{h.name}</span>}
                <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                  <span className={`block h-full ${life > 30 ? "bg-[#7ed957]" : "bg-[#ff5a4d]"}`} style={{ width: `${life}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {!playing && (
        <div className="absolute inset-0 flex touch-auto overflow-y-auto bg-[#0b1220]/45 p-4">
          <div className="m-auto w-full max-w-[460px] rounded-xl bg-[#0b1220]/92 p-6 md:p-8">
            <h2 className="text-[34px] leading-[1.1] font-bold" style={{ fontFamily: "var(--font-outfit)" }}>
              {won ? "Nasi goreng siap" : phase === "pause" ? "Jeda" : phase === "error" ? "Game tidak bisa dibuka" : "Pulau Rempah"}
            </h2>
            <p className="mt-2 text-[16px] leading-6 text-white/85">
              {won
                ? `Lima bahan terkumpul dan matang dalam ${Math.floor(hud.won / 60)} menit ${hud.won % 60} detik.`
                : phase === "error"
                  ? "Perangkat atau koneksi ini gagal memuat grafis 3D. Coba lagi, atau pakai browser lain."
                  : "Dapur kehabisan bahan. Jelajahi pulau, kumpulkan telur, cabai, bawang, beras, dan kecap, lalu masak nasi goreng."}
            </p>
            {(phase === "ready" || phase === "pause") && !won && <p className="mt-2 text-[15px] leading-6 text-white/85">Naga Es tidur di pulau salju, barat laut. Titik biru muda di peta.</p>}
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
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button type="button" disabled={phase === "loading"} onClick={won || phase === "error" ? restart : play} className="min-h-12 rounded-lg bg-[#2557e6] px-6 text-[16px] font-semibold hover:bg-[#1f4acb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:bg-white/20">
                {phase === "loading" ? "Memuat pulau" : won ? "Main lagi" : phase === "error" ? "Coba lagi" : phase === "pause" ? "Lanjut" : "Mulai main"}
              </button>
              {(phase === "ready" || phase === "pause") && !won && (
                <button type="button" aria-pressed={muted} onClick={() => setMuted((m) => !m)} className="min-h-12 rounded-lg border border-white/35 px-4 text-[15px] font-semibold hover:bg-white/10">
                  {muted ? "Suara mati" : "Suara nyala"}
                </button>
              )}
              <Link href="/" className="flex min-h-12 items-center px-2 text-[15px] underline underline-offset-4">
                Kembali ke Takar
              </Link>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Health({ hp }: { hp: number }) {
  return (
    <>
      <div className="h-3 overflow-hidden rounded border border-white/80 bg-[#0b1220]/80" role="meter" aria-label="Darah" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hp}>
        <div className={`h-full transition-[width] ${hp > 30 ? "bg-[#7ed957]" : "bg-[#ff5a4d]"}`} style={{ width: `${hp}%` }} />
      </div>
      <p className="mt-0.5 text-center text-[13px] font-semibold tabular-nums [text-shadow:0_1px_3px_#0b1220]">{hp} / 100</p>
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

function Joystick({ onChange }: { onChange: (x: number, y: number) => void }) {
  const knob = useRef<HTMLSpanElement>(null);
  const id = useRef<number | null>(null);
  const set = (x: number, y: number) => {
    if (knob.current) knob.current.style.transform = `translate(${x * 40}px, ${-y * 40}px)`;
    onChange(x, y);
  };
  const move = (e: PointerEvent) => {
    if (id.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left - box.width / 2) / 46;
    const y = -(e.clientY - box.top - box.height / 2) / 46;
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
      className="pointer-events-auto absolute bottom-[max(28px,env(safe-area-inset-bottom))] left-4 flex size-32 touch-none items-center justify-center rounded-full border-2 border-white/60 bg-[#0b1220]/35"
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
