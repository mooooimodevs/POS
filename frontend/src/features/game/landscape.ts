import { useSyncExternalStore } from "react";

const UPRIGHT = "(orientation: portrait) and (pointer: coarse)";
const subscribe = (changed: () => void) => {
  const query = window.matchMedia(UPRIGHT);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/** True while a phone is held upright. The game then draws itself a quarter turn clockwise, so it is always wide. */
export const useUpright = () => useSyncExternalStore(subscribe, () => window.matchMedia(UPRIGHT).matches, () => false);

/** Lock the phone in landscape where the browser can. iPhones cannot, and keep the turned drawing. */
export async function lieDown() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }).lock?.("landscape");
  } catch {}
}
