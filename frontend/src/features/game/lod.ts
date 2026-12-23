import * as THREE from "three";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

/** Set by the graphics tier: scales every distance at which a coarse version takes over. */
export const detail = { scale: 1 };
export const lodReady = MeshoptSimplifier.ready;

type Range = [start: number, count: number];
const ranges = new WeakMap<THREE.BufferGeometry, { full: Range; low: Range }>();

/**
 * Append a coarse version to the index. Both versions share the vertices, so it costs a few KB, and switching is only
 * a different part of the index. `border` keeps the outer edge as it is, for pieces that must meet without gaps.
 */
export function addLow(geometry: THREE.BufferGeometry, share: number, error: number, border = false) {
  const index = geometry.index;
  if (!index || index.count < 600 || ranges.has(geometry) || !MeshoptSimplifier.supported) return;
  const position = geometry.getAttribute("position");
  const points = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) points.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
  const full = Uint32Array.from(index.array);
  const [low] = MeshoptSimplifier.simplify(full, points, 3, Math.floor((full.length * share) / 3) * 3, error, border ? ["LockBorder"] : []);
  if (low.length > full.length * 0.8) return;
  const both = position.count > 65535 ? new Uint32Array(full.length + low.length) : new Uint16Array(full.length + low.length);
  both.set(full);
  both.set(low, full.length);
  geometry.setIndex(new THREE.BufferAttribute(both, 1));
  geometry.setDrawRange(0, full.length);
  ranges.set(geometry, { full: [0, full.length], low: [full.length, low.length] });
}

const here = new THREE.Vector3();
const there = new THREE.Vector3();
/** Draw the coarse version from `far` meters on, and always for the shadow. Every mesh that shares the geometry needs this. */
export function byDistance(mesh: THREE.Mesh, far: number) {
  const pair = ranges.get(mesh.geometry);
  if (!pair) return;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const away = here.setFromMatrixPosition(mesh.matrixWorld).distanceTo(there.setFromMatrixPosition(camera.matrixWorld));
    mesh.geometry.setDrawRange(...(away > far * detail.scale ? pair.low : pair.full));
  };
  mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(...pair.low);
}

/** Give every mesh of a model a coarse version. */
export function coarsen(root: THREE.Object3D, far: number, share = 0.35, error = 0.02) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    addLow(o.geometry, share, error);
    byDistance(o, far);
  });
}

/** Drop the copy in main memory once the graphics card has the data. Only for geometry nothing reads again. */
export function release(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingSphere();
  const drop = function (this: THREE.BufferAttribute) {
    (this as { array: unknown }).array = null;
  };
  for (const a of [...Object.values(geometry.attributes), geometry.index]) if (a instanceof THREE.BufferAttribute) a.onUpload(drop);
}
