/*
  Turns e2e/.recordings/raw.webm into landing assets:
    public/landing-v3/demo-loop.webm  VP9, 1280x800, no audio
    public/landing-v3/demo-loop.mp4   H.264 (faststart), 1280x800, no audio
    public/landing-v3/demo-poster.avif
    public/landing-v3/demo-id.vtt     Indonesian captions, one cue per chapter
  and rewrites chapter timestamps in src/features/landing/data/demo-chapters.ts.
  Usage: node scripts/encode-demo.mjs
*/
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ffmpeg from "ffmpeg-static";
import sharp from "sharp";

const ROOT = join(import.meta.dirname, "..");
const REC = join(ROOT, "e2e", ".recordings");
const OUT = join(ROOT, "public", "landing-v3");
const marks = JSON.parse(readFileSync(join(REC, "marks.json"), "utf8"));

const ORDER = ["ringkasan", "radar-shift", "untung-riil", "cek-promo", "papan-basi"];
const start = Math.max(0, marks.ringkasan - 0.2);
const end = marks.end;
const duration = +(end - start).toFixed(2);

const run = (args) => execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
const input = ["-ss", String(start), "-t", String(duration), "-i", join(REC, "raw.webm")];
const vf = ["-vf", "scale=1280:800:flags=lanczos,fps=30", "-an"];

run([...input, ...vf, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "38", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", join(OUT, "demo-loop.webm")]);
run([...input, ...vf, "-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", join(OUT, "demo-loop.mp4")]);
run([...input, "-frames:v", "1", "-vf", "scale=1280:800", join(REC, "poster.png")]);
await sharp(join(REC, "poster.png")).avif({ quality: 55, effort: 6 }).toFile(join(OUT, "demo-poster.avif"));

const t = (s) => {
  const m = Math.floor(s / 60);
  const r = (s - m * 60).toFixed(3).padStart(6, "0");
  return `00:${String(m).padStart(2, "0")}:${r}`;
};
const starts = ORDER.map((id) => Math.max(0, +(marks[id] - start).toFixed(1)));
starts[0] = 0;

const CUES = [
  "Ringkasan: Peta Kebocoran bulan ini, Rp5.339.000. Pilih kotak untuk melihat cara menambal.",
  "Radar Shift: kas paling sering kurang di shift malam, Jumat dan Sabtu.",
  "Untung Riil: penjualan lewat aplikasi pesan-antar hanya menyisakan untung 35%.",
  "Cek Promo: beli 2 gratis 1 es teh justru mengurangi untung Rp612 rb.",
  "Papan Basi: bahan yang harus habis hari ini dan saran porsi untuk besok.",
];
let vtt = "WEBVTT\n\n";
starts.forEach((s, i) => {
  const e = i + 1 < starts.length ? starts[i + 1] : duration;
  vtt += `${i + 1}\n${t(s)} --> ${t(e)}\n${CUES[i]}\n\n`;
});
writeFileSync(join(OUT, "demo-id.vtt"), vtt);

const chaptersFile = join(ROOT, "src", "landing-v3", "data", "demo-chapters.ts");
let src = readFileSync(chaptersFile, "utf8");
ORDER.forEach((id, i) => {
  src = src.replace(new RegExp(`(id: "${id}",[^}]*start: )[\\d.]+`), `$1${starts[i]}`);
});
src = src.replace(/DEMO_VIDEO_DURATION = [\d.]+/, `DEMO_VIDEO_DURATION = ${Math.round(duration)}`);
writeFileSync(chaptersFile, src);

for (const f of ["demo-loop.webm", "demo-loop.mp4", "demo-poster.avif"]) {
  console.log(f, (statSync(join(OUT, f)).size / 1024).toFixed(0), "KB");
}
console.log({ duration, starts });
