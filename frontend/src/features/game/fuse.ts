import * as THREE from "three";

/**
 * Join the pieces of every joint that share a bucket into one mesh. A model from Blender has one mesh per color
 * per joint, and each costs a draw call for itself, its outline and its shadow. The color, and the shine in the
 * fourth channel, move into the vertices, so one material can paint them all.
 */
export function fuse(root: THREE.Object3D, bucketOf: (material: string) => string, shineOf: (material: string) => number = () => 0) {
  const joints: THREE.Object3D[] = [];
  root.traverse((o) => void joints.push(o));
  // a joined piece already carries its color; painting it again would darken it
  const done = new Set<THREE.Object3D>();
  for (const joint of joints) {
    if (done.has(joint)) continue;
    // the loader numbers the pieces of a joint: Head_1, Head_2, ...
    const pieces = joint.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && /_\d+$/.test(o.name) && !o.children.length);
    if (joint instanceof THREE.Mesh) joint.geometry = join([joint], shineOf);
    const buckets = new Map<string, THREE.Mesh[]>();
    for (const p of pieces) {
      const key = bucketOf((p.material as THREE.Material).name);
      buckets.set(key, [...(buckets.get(key) ?? []), p]);
    }
    for (const [first, ...rest] of buckets.values()) {
      if (!first) continue;
      first.geometry = join([first, ...rest], shineOf);
      done.add(first);
      for (const p of rest) {
        p.removeFromParent();
        done.add(p);
      }
    }
  }
}

/** One geometry out of several placed and colored ones, for things that never move against each other. */
export function bundle(parts: { shape: THREE.BufferGeometry; at: [number, number, number]; size?: number | [number, number, number]; turn?: [number, number, number]; color?: string }[]) {
  const put = new THREE.Object3D();
  return join(
    parts.map(({ shape, at, size = 1, turn = [0, 0, 0], color = "#ffffff" }) => {
      put.position.set(...at);
      put.rotation.set(...turn);
      if (typeof size === "number") put.scale.setScalar(size);
      else put.scale.set(...size);
      put.updateMatrix();
      return new THREE.Mesh(shape.clone().applyMatrix4(put.matrix), new THREE.MeshBasicMaterial({ color }));
    }),
    () => 1,
  );
}

function join(pieces: THREE.Mesh[], shineOf: (material: string) => number) {
  const total = pieces.reduce((n, p) => n + p.geometry.getAttribute("position").count, 0);
  const position = new Float32Array(total * 3);
  // whole numbers: 24 bytes a vertex instead of 40
  const normal = new Int8Array(total * 4);
  const color = new Uint16Array(total * 4);
  const index: number[] = [];
  let at = 0;
  for (const { geometry, material } of pieces) {
    const { color: paint, name } = material as THREE.MeshStandardMaterial;
    const p = geometry.getAttribute("position");
    const n = geometry.getAttribute("normal");
    const shade = geometry.getAttribute("color");
    for (let i = 0; i < p.count; i++) {
      position.set([p.getX(i), p.getY(i), p.getZ(i)], (at + i) * 3);
      normal.set([n.getX(i) * 127, n.getY(i) * 127, n.getZ(i) * 127, 0].map(Math.round), (at + i) * 4);
      color.set([paint.r * (shade?.getX(i) ?? 1), paint.g * (shade?.getY(i) ?? 1), paint.b * (shade?.getZ(i) ?? 1), shineOf(name)].map((v) => Math.round(Math.min(v, 1) * 65535)), (at + i) * 4);
    }
    if (geometry.index) for (let i = 0; i < geometry.index.count; i++) index.push(at + geometry.index.getX(i));
    else for (let i = 0; i < p.count; i++) index.push(at + i);
    at += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(position, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
  out.setAttribute("color", new THREE.BufferAttribute(color, 4, true));
  out.setIndex(index);
  return out;
}
