"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { createStoredFlag, useMediaQuery } from "../lib/clientStore";

type MotionPrefs = {
  /** OS-level prefers-reduced-motion. */
  reduced: boolean;
  /** "Jeda gerak" pressed (or reduced motion): loops stop, shaders hold one frame. */
  paused: boolean;
  setPaused: (v: boolean) => void;
  /** Viewport >= 768px: tilt, parallax and cursor camera allowed. */
  wide: boolean;
};

const pausedFlag = createStoredFlag("tambal.landing.motionPaused");

const Ctx = createContext<MotionPrefs>({ reduced: false, paused: false, setPaused: () => {}, wide: true });

export function MotionPrefsProvider({ children }: { children: React.ReactNode }) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)", false);
  const wide = useMediaQuery("(min-width: 768px)", true);
  const userPaused = useSyncExternalStore(pausedFlag.subscribe, pausedFlag.get, () => false);

  const value = useMemo<MotionPrefs>(
    () => ({ reduced, wide, paused: userPaused || reduced, setPaused: pausedFlag.set }),
    [reduced, wide, userPaused],
  );

  return (
    <Ctx.Provider value={value}>
      <div data-motion={value.paused ? "paused" : "running"} className="contents">
        {children}
      </div>
    </Ctx.Provider>
  );
}

export const useMotionPrefs = () => useContext(Ctx);
