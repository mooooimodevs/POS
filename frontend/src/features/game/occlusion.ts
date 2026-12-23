import * as THREE from "three";

/** Rays sample the land this often, in meters. No hill on the island is thinner. */
const STRIDE = 3;
/** Checks are spread over this many frames. */
export const TURNS = 6;

/**
 * Occlusion against the land. The mountain and the cliffs are the only things big enough to hide much, and the height
 * grid already knows them, so a few steps along a ray replace drawing the scene a second time.
 */
export function createOcclusion(height: (x: number, z: number) => number) {
  const eye = new THREE.Vector3();
  let turn = 0;
  const covered = (x: number, y: number, z: number) => {
    const steps = Math.min(40, Math.ceil(Math.hypot(x - eye.x, z - eye.z) / STRIDE));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (height(eye.x + (x - eye.x) * t, eye.z + (z - eye.z) * t) > eye.y + (y - eye.y) * t + 0.4) return true;
    }
    return false;
  };
  return {
    enabled: true,
    /** Call once per frame. False right after the camera jumped: then nothing known about hidden things holds. */
    begin(camera: THREE.Vector3) {
      const jumped = camera.distanceToSquared(eye) > 36;
      eye.copy(camera);
      turn = (turn + 1) % TURNS;
      return !jumped && this.enabled;
    },
    due: (i: number) => i % TURNS === turn,
    /** True when neither side nor the top of an upright thing can be seen. */
    hides(x: number, top: number, z: number, wide: number) {
      const dx = x - eye.x;
      const dz = z - eye.z;
      const far = Math.hypot(dx, dz);
      if (far < 20) return false;
      const sx = (-dz / far) * wide;
      const sz = (dx / far) * wide;
      return covered(x, top, z) && covered(x + sx, top, z + sz) && covered(x - sx, top, z - sz);
    },
    /** The same for a box: a grid of points over its top. */
    hidesBox({ min, max }: THREE.Box3) {
      if (Math.hypot(Math.max(min.x - eye.x, eye.x - max.x, 0), Math.max(min.z - eye.z, eye.z - max.z, 0)) < 20) return false;
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (!covered(min.x + ((max.x - min.x) * i) / 4, max.y, min.z + ((max.z - min.z) * j) / 4)) return false;
      return true;
    },
  };
}
