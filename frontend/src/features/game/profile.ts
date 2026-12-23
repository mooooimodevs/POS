import type * as THREE from "three";

/** Open the game with ?profil to see what each frame costs. */
export const profiling = () => new URLSearchParams(window.location.search).has("profil");

type TimerExt = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

export function createProfile(renderer: THREE.WebGLRenderer, host: HTMLElement) {
  const box = document.createElement("pre");
  box.className = "pointer-events-none absolute bottom-3 left-3 z-10 rounded bg-[#0b1220]/85 px-3 py-2 text-[12px] leading-4 text-white tabular-nums";
  host.appendChild(box);
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as TimerExt | null;
  let query: WebGLQuery | null = null;
  let measuring = false;
  let gpu = 0;
  let began = 0;
  let drawn = 0;
  const sums = { frames: 0, logic: 0, draw: 0, since: performance.now(), worst: 0, last: performance.now() };
  return {
    begin() {
      began = performance.now();
    },
    draw() {
      drawn = performance.now();
      if (!timer || query) return;
      query = gl.createQuery();
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      measuring = true;
    },
    end(note: string) {
      if (timer && query) {
        if (measuring) gl.endQuery(timer.TIME_ELAPSED_EXT);
        else if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
          if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) gpu = Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1e6;
          gl.deleteQuery(query);
          query = null;
        }
        measuring = false;
      }
      const now = performance.now();
      sums.frames++;
      sums.logic += drawn - began;
      sums.draw += now - drawn;
      sums.worst = Math.max(sums.worst, now - sums.last);
      sums.last = now;
      const span = now - sums.since;
      if (span < 500) return;
      const { render, memory, programs } = renderer.info;
      const heap = (performance as { memory?: { usedJSHeapSize: number } }).memory;
      box.textContent = [
        `${Math.round((sums.frames * 1000) / span)} fps, terlama ${sums.worst.toFixed(0)} ms`,
        `CPU logika ${(sums.logic / sums.frames).toFixed(1)} ms, gambar ${(sums.draw / sums.frames).toFixed(1)} ms`,
        `GPU ${timer ? `${gpu.toFixed(1)} ms` : "tidak terukur di browser ini"}`,
        `${render.calls} draw call, ${Math.round(render.triangles / 1000)} ribu segitiga`,
        `${memory.geometries} geometri, ${memory.textures} tekstur, ${programs?.length ?? 0} shader`,
        ...(heap ? [`memori JS ${Math.round(heap.usedJSHeapSize / 1048576)} MB`] : []),
        `${renderer.domElement.width} x ${renderer.domElement.height}, ${note}`,
      ].join("\n");
      Object.assign(sums, { frames: 0, logic: 0, draw: 0, since: now, worst: 0 });
    },
    dispose: () => box.remove(),
  };
}
