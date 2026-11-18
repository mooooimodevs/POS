"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BrowserFrame } from "../components/BrowserFrame";
import { ChapterList } from "../components/ChapterList";
import { YouTubeFacade } from "../components/YouTubeFacade";
import { useMotionPrefs } from "../components/MotionPrefs";
import { DEMO_CHAPTERS, DEMO_VIDEO_DURATION, DEMO_VIDEO_ID } from "../data/demo-chapters";
import { readSaveData, useStaticClientValue } from "../lib/clientStore";

function setTrackMode(v: HTMLVideoElement | null, on: boolean) {
  const track = v?.textTracks[0];
  if (track) track.mode = on ? "showing" : "hidden";
}

type Status = "loading" | "ready" | "error";

function chapterAt(t: number) {
  let idx = 0;
  DEMO_CHAPTERS.forEach((c, i) => {
    if (t >= c.start) idx = i;
  });
  return idx;
}

export function DemoVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const { paused: motionPaused } = useMotionPrefs();
  const [status, setStatus] = useState<Status>("loading");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [captions, setCaptions] = useState(true);
  const saveData = useStaticClientValue(readSaveData, true);
  const userPaused = useRef(false);

  // Autoplay only when visible, and never under Save-Data / reduced motion /
  // the page-level motion pause. Those get the poster and a play button.
  const autoplayAllowed = !saveData && !motionPaused;

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        if (e.isIntersecting && autoplayAllowed && !userPaused.current) v.play().catch(() => undefined);
        if (!e.isIntersecting) v.pause();
      },
      { threshold: 0.35 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [autoplayAllowed]);

  useEffect(() => {
    setTrackMode(video.current, captions);
  }, [captions, status]);

  const active = chapterAt(time);
  const cur = DEMO_CHAPTERS[active]!;
  const end = DEMO_CHAPTERS[active + 1]?.start ?? DEMO_VIDEO_DURATION;
  const progress = Math.min(Math.max((time - cur.start) / (end - cur.start), 0), 1);

  const seek = (i: number) => {
    const v = video.current;
    const c = DEMO_CHAPTERS[i];
    if (!v || !c) return;
    v.currentTime = c.start + 0.05;
    setTime(c.start);
    if (v.paused) {
      userPaused.current = false;
      v.play().catch(() => undefined);
    }
  };

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      userPaused.current = false;
      v.play().catch(() => setStatus("error"));
    } else {
      userPaused.current = true;
      v.pause();
    }
  };

  return (
    <section id="demo" aria-labelledby="demo-title" className="scroll-mt-20 py-24 sm:py-32">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="max-w-[720px]">
          <h2 id="demo-title" className="lv-h2 text-fg">Satu warung, lima pertanyaan, kurang dari 20 detik.</h2>
          <p className="lv-lead mt-5 text-fg-muted">
            Rekaman Mode Demo apa adanya. Pilih bab di samping untuk lompat ke bagian yang kamu cari.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
          <BrowserFrame url="tambal.app/demo">
            <div className="relative aspect-[1280/800] bg-void">
              <video
                ref={video}
                className="absolute inset-0 h-full w-full object-cover"
                width={1280}
                height={800}
                muted
                loop
                playsInline
                preload="metadata"
                poster="/landing-v3/demo-poster.avif"
                aria-label="Rekaman Mode Demo Tambal tanpa suara: Peta Kebocoran, Radar Shift, Untung Riil, Cek Promo, Papan Basi"
                onLoadedMetadata={() => setStatus("ready")}
                onError={() => setStatus("error")}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
              >
                <source src="/landing-v3/demo-loop.webm" type="video/webm; codecs=vp9" onError={() => undefined} />
                <source src="/landing-v3/demo-loop.mp4" type="video/mp4" onError={() => setStatus("error")} />
                <track kind="captions" srcLang="id" label="Bahasa Indonesia" src="/landing-v3/demo-id.vtt" default />
              </video>

              {status === "error" ? (
                <div className="absolute inset-0 grid place-items-center bg-void/85 p-6 text-center">
                  <div>
                    <p className="text-[16px] text-fg">Video belum bisa diputar di sini.</p>
                    <Link href="/demo" className="lv-link mt-2 inline-block text-[15px]">Buka Mode Demo langsung</Link>
                  </div>
                </div>
              ) : null}

              {status !== "error" && !playing ? (
                <button type="button" onClick={toggle} className="group absolute inset-0 grid place-items-center" aria-label="Putar rekaman demo">
                  <span className="lv-btn lv-btn-primary group-hover:bg-primary-hover">{status === "loading" ? "Memuat video…" : "Putar"}</span>
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2">
              <button type="button" onClick={toggle} disabled={status === "error"} className="lv-btn lv-btn-ghost min-h-11 px-3 text-[14px]" aria-label={playing ? "Jeda rekaman" : "Putar rekaman"}>
                {playing ? "Jeda" : "Putar"}
              </button>
              <button type="button" onClick={() => setCaptions((c) => !c)} aria-pressed={captions} className="lv-btn lv-btn-ghost min-h-11 px-3 text-[14px]">
                Teks {captions ? "nyala" : "mati"}
              </button>
              <span className="lv-label ml-auto pr-1 text-fg-muted">
                {Math.floor(time).toString().padStart(2, "0")} / {DEMO_VIDEO_DURATION} dtk
              </span>
            </div>
          </BrowserFrame>

          <div className="flex flex-col">
            <ChapterList chapters={DEMO_CHAPTERS} activeIndex={active} progress={progress} onSelect={seek} />
            <div className="mt-6 flex flex-wrap gap-3 lg:mt-auto">
              <YouTubeFacade videoId={DEMO_VIDEO_ID} />
              <Link href="/demo" className="lv-btn lv-btn-primary">Coba sendiri</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
