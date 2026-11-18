/** Reads landing tokens from CSS so shaders never carry their own hex values. */
const NAMES = ["void", "void-2", "void-3", "primary", "accent", "accent-2"] as const;
export type ShaderPalette = Record<(typeof NAMES)[number], [number, number, number]>;

function parse(value: string): [number, number, number] {
  const v = value.trim();
  const hex = v.startsWith("#") ? v.slice(1) : "";
  if (hex.length === 6) {
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  }
  const m = v.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
  return [0, 0, 0];
}

export function readPalette(el: Element | null): ShaderPalette {
  const scope = el?.closest(".landing-v3") ?? document.querySelector(".landing-v3") ?? document.documentElement;
  const cs = getComputedStyle(scope);
  const out = {} as ShaderPalette;
  for (const n of NAMES) out[n] = parse(cs.getPropertyValue(`--lv-${n}`));
  return out;
}
