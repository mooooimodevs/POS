"use client";

import { useSyncExternalStore } from "react";
import { createStoredFlag, useMediaQuery } from "../lib/clientStore";

/*
  Motion preferences are read from external stores, not React context.
  Below-the-fold sections hydrate late inside their own Suspense boundaries;
  a context value that changes after hydration (viewport width, the pause
  flag) would reach those still-dehydrated boundaries and make React throw
  their server HTML away. Store subscriptions do not propagate that way.
*/

type MotionPrefs = {
  /** OS-level prefers-reduced-motion. */
  reduced: boolean;
  /** "Jeda gerak" pressed (or reduced motion): looping animations stop. */
  paused: boolean;
  setPaused: (v: boolean) => void;
  /** Viewport >= 768px. */
  wide: boolean;
};

const pausedFlag = createStoredFlag("arus.landing.motionPaused");

export function useMotionPrefs(): MotionPrefs {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)", false);
  // Server assumes a phone (mobile-first): phones never re-render after
  // hydration, desktops switch once.
  const wide = useMediaQuery("(min-width: 768px)", false);
  const userPaused = useSyncExternalStore(pausedFlag.subscribe, pausedFlag.get, () => false);
  return { reduced, wide, paused: userPaused || reduced, setPaused: pausedFlag.set };
}

/** Exposes the pause state as data-motion for CSS loops (hero flow, conic border). */
export function MotionPrefsProvider({ children }: { children: React.ReactNode }) {
  const { paused } = useMotionPrefs();
  return (
    <div data-motion={paused ? "paused" : "running"} className="contents">
      {children}
    </div>
  );
}
