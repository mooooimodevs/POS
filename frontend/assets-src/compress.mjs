/**
 * Raw models from Blender (assets-src/models) to what the game downloads (public/game).
 * Run after rebuilding a model: pnpm models
 */
import { readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, prune, reorder, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const from = fileURLToPath(new URL("./models/", import.meta.url));
const to = fileURLToPath(new URL("../public/game/", import.meta.url));

/** Positions stay plain floats: storing them as integers would put a scale on every joint. A tenth of a millimeter is plenty. */
const STEP = 8192;
const whole = (accessor, Type, top) => {
  const source = accessor.getArray();
  const size = accessor.getElementSize();
  const read = accessor.getNormalized() ? 1 / (source instanceof Uint16Array ? 65535 : 255) : 1;
  accessor.setArray(Type.from({ length: accessor.getCount() * size }, (_, i) => Math.round(source[i] * read * top))).setNormalized(true);
};

for (const name of readdirSync(from).filter((f) => f.endsWith(".glb"))) {
  const doc = await io.read(from + name);
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const position = p.getAttribute("POSITION");
      position.setArray(position.getArray().map((v) => Math.round(v * STEP) / STEP));
      whole(p.getAttribute("NORMAL"), Int8Array, 127);
      const color = p.getAttribute("COLOR_0");
      if (color) whole(color, Uint8Array, 255);
    }
  await doc.transform(dedup(), weld(), reorder({ encoder: MeshoptEncoder, target: "size" }), prune({ keepLeaves: true, keepAttributes: true }));
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(to + name, doc);
  console.log(name.padEnd(12), `${Math.round(statSync(from + name).size / 1024)} KB`.padStart(8), "->", `${Math.round(statSync(to + name).size / 1024)} KB`.padStart(7));
}
