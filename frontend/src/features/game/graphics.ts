/** Graphics tiers, lightest first. */
export const QUALITIES = ["super", "rendah", "menengah", "tinggi"] as const;
export type Quality = (typeof QUALITIES)[number];

type Tier = {
  /** Most pixels drawn per frame, whatever the size of the screen. */
  pixels: number;
  /** Side of the shadow map; 0 leaves only a round patch under the hero. */
  shadow: number;
  /** Share of the grass blades. */
  grass: number;
  /** Trees closer than this get full detail and a shadow. */
  trees: number;
  /** Scales how far away slimes are still drawn. */
  reach: number;
  /** Scales the distance at which coarse models take over. */
  detail: number;
};
export const TIERS: Record<Quality, Tier> = {
  super: { pixels: 450_000, shadow: 0, grass: 0.12, trees: 12, reach: 0.65, detail: 0.35 },
  rendah: { pixels: 800_000, shadow: 1024, grass: 0.35, trees: 20, reach: 0.8, detail: 0.7 },
  menengah: { pixels: 2_100_000, shadow: 2048, grass: 0.7, trees: 28, reach: 1, detail: 1 },
  tinggi: { pixels: 5_000_000, shadow: 2048, grass: 1, trees: 34, reach: 1, detail: 1.5 },
};
export const lighter = (q: Quality): Quality | null => QUALITIES[QUALITIES.indexOf(q) - 1] ?? null;

export const ratioFor = (q: Quality, width: number, height: number) => Math.min(window.devicePixelRatio, 2.5, Math.sqrt(TIERS[q].pixels / (width * height)));

/** First guess from what the browser tells about the device. The engine corrects it with the measured frame rate. */
export function recommend(gl: WebGL2RenderingContext, touch: boolean): Quality {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  // only Chromium reports memory, and never more than 8
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? (touch ? 4 : 8);
  const cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|basic render/i.test(gpu) || memory <= 2 || cores <= 2) return "super";
  if (touch) return /adreno.*\b[78]\d\d|mali-g(7[1-9]|[6-9]\d\d)|immortalis|xclipse|apple/i.test(gpu) && memory >= 4 ? "menengah" : "rendah";
  if (/rtx|gtx|radeon.*\brx\b|\barc\b|apple m\d/i.test(gpu) && memory >= 8) return "tinggi";
  // graphics built into the processor: fine for the game, not for a full screen of pixels
  if (/intel|radeon\(tm\) graphics|vega/i.test(gpu) || memory <= 4 || cores <= 4) return "rendah";
  return "menengah";
}

const KEY = "pulau-rempah-grafis";
export function savedQuality(): Quality | null {
  try {
    return QUALITIES.find((q) => q === localStorage.getItem(KEY)) ?? null;
  } catch {
    return null;
  }
}
export function saveQuality(q: Quality | null) {
  try {
    if (q) localStorage.setItem(KEY, q);
    else localStorage.removeItem(KEY);
  } catch {}
}
