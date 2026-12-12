"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** Media query as external store: server renders `serverValue`, client subscribes. */
export function useMediaQuery(query: string, serverValue: boolean): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** A value read once from the browser that never changes during the visit. */
export function useStaticClientValue<T>(read: () => T, serverValue: T): T {
  return useSyncExternalStore(noop, read, () => serverValue);
}

export function readSaveData(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
}

export function readWeakDevice(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
}

/** Tiny localStorage-backed boolean store with change notification. */
export function createStoredFlag(key: string) {
  const listeners = new Set<() => void>();
  let mem: boolean | null = null;
  const read = () => {
    if (mem !== null) return mem;
    try {
      mem = window.localStorage.getItem(key) === "1";
    } catch {
      mem = false;
    }
    return mem;
  };
  return {
    subscribe(cb: () => void) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    get: read,
    set(v: boolean) {
      mem = v;
      try {
        window.localStorage.setItem(key, v ? "1" : "0");
      } catch {
        /* storage blocked: keep in memory only */
      }
      listeners.forEach((l) => l());
    },
  };
}

/** Writes an OGL uniform value. Kept outside components on purpose. */
export function setUniform(u: Record<string, { value: unknown }>, key: string, value: unknown) {
  const slot = u[key];
  if (slot) slot.value = value;
}
