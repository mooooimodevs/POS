"use client";

/**
 * Resolves when the element matching `selector` comes within `margin` of the
 * viewport, receives keyboard focus, or the page has been idle for a while.
 * Used to delay hydration (not rendering) of below-the-fold sections: their
 * server HTML is on screen immediately, the JS work waits until it matters.
 * On the server it resolves at once, so SSR output is complete.
 */
export function whenNear(selector: string, margin = "800px", idleMs = 6000): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const el = document.querySelector(selector);
  if (!el || !("IntersectionObserver" in window)) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      io.disconnect();
      el.removeEventListener("focusin", finish);
      window.clearTimeout(timer);
      resolve();
    };
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && finish(), { rootMargin: `${margin} 0px` });
    io.observe(el);
    el.addEventListener("focusin", finish);
    const timer = window.setTimeout(() => {
      const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1));
      ric(finish, { timeout: 4000 });
    }, idleMs);
  });
}
