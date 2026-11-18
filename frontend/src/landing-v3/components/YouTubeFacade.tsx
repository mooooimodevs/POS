"use client";

import { useRef, useState } from "react";

/**
 * "Tonton demo lengkap" button + modal. Nothing from YouTube loads until the
 * modal opens (thumbnail) and the user presses play (nocookie iframe).
 * Native <dialog> gives Escape-to-close, focus trapping and focus return.
 */
export function YouTubeFacade({ videoId }: { videoId: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [playing, setPlaying] = useState(false);

  if (!videoId) {
    // TODO(landing-v3): isi DEMO_VIDEO_ID setelah video lengkap diunggah ke YouTube.
    return (
      <button type="button" disabled className="lv-btn lv-btn-ghost" aria-describedby="demo-full-soon">
        Tonton demo lengkap
        <span id="demo-full-soon" className="lv-label text-fg-muted">segera</span>
      </button>
    );
  }

  const close = () => {
    ref.current?.close();
  };

  return (
    <>
      <button type="button" className="lv-btn lv-btn-ghost" onClick={() => ref.current?.showModal()} aria-haspopup="dialog">
        Tonton demo lengkap
      </button>
      <dialog
        ref={ref}
        aria-label="Video demo lengkap Tambal"
        onClose={() => setPlaying(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="m-auto w-[min(960px,calc(100vw-32px))] rounded-[20px] bg-void-2 p-0 text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] backdrop:bg-void/85"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-2">
          <p className="text-[14px] text-fg-muted">Demo lengkap Tambal</p>
          <button type="button" onClick={close} className="lv-btn lv-btn-ghost min-h-11 px-3" aria-label="Tutup video">
            Tutup
          </button>
        </div>
        <div className="relative aspect-video w-full bg-void">
          {playing ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&cc_lang_pref=id&cc_load_policy=1`}
              title="Video demo lengkap Tambal"
              width={960}
              height={540}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 h-full w-full"
            />
          ) : (
            <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 h-full w-full" aria-label="Putar video demo lengkap">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" width={480} height={360} className="h-full w-full object-cover opacity-80" />
              <span className="lv-btn lv-btn-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 group-hover:bg-primary-hover">Putar</span>
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
