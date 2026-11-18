"use client";

import { useEffect, useState } from "react";
import { readSaveData, useMediaQuery, useStaticClientValue } from "../lib/clientStore";

export type ShaderSupport =
  | { status: "pending" }
  | { status: "ok" }
  | { status: "fallback"; reason: "no-webgl2" | "reduced-motion" | "save-data" };

let webgl2: boolean | null = null;

function hasWebGL2(): boolean {
  if (webgl2 !== null) return webgl2;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    webgl2 = Boolean(gl);
    // Release the probe context right away so it never counts as a second one.
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl2 = false;
  }
  return webgl2;
}

const PENDING: ShaderSupport = { status: "pending" };
const OK: ShaderSupport = { status: "ok" };
const NO_GL: ShaderSupport = { status: "fallback", reason: "no-webgl2" };
const REDUCED: ShaderSupport = { status: "fallback", reason: "reduced-motion" };
const SAVE: ShaderSupport = { status: "fallback", reason: "save-data" };

/** Decides whether live shaders may run: WebGL2, no reduced motion, no Save-Data. */
export function useWebGLSupport(): ShaderSupport {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)", false);
  const saveData = useStaticClientValue(readSaveData, false);
  const gl = useStaticClientValue<boolean | null>(hasWebGL2, null);
  if (gl === null) return PENDING;
  if (reduced) return REDUCED;
  if (saveData) return SAVE;
  return gl ? OK : NO_GL;
}

type ShaderModule = typeof import("./ShaderCanvas");
let modulePromise: Promise<ShaderModule> | null = null;

/**
 * Loads OGL + ShaderCanvas only after the page has loaded and the main thread
 * is idle, so the shader never competes with the LCP text.
 */
export function useShaderModule(enabled: boolean): ShaderModule | null {
  const [mod, setMod] = useState<ShaderModule | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () => {
      modulePromise ??= import("./ShaderCanvas");
      modulePromise.then((m) => alive && setMod(m)).catch((err) => console.error("[landing-v3] shader module failed", err));
    };
    const idle = () => {
      const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
      ric(load, { timeout: 2500 });
    };
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
    return () => {
      alive = false;
      window.removeEventListener("load", idle);
    };
  }, [enabled]);
  return mod;
}
