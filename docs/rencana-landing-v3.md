# Rencana: Landing v3 "Tech Shader"

Status: rencana kerja, 2026-11-18. Repo dimulai dari nol (belum ada PRD.md, desain.md, frontend lama).

## Keputusan yang sudah diambil pemilik

| Topik | Keputusan |
|---|---|
| Stack | Next.js (App Router) + React 19, Tailwind v4, `motion/react`, TypeScript strict, monorepo pnpm (`frontend/`) |
| Mode antislop | During + audit akhir (`docs/audit/antislop-001-2026-11-18.md`) |
| Testimoni | Orbit dibangun, isi placeholder kurung `[Kutipan wawancara UMKM]` berlabel. Tanpa nama/kota karangan (R-18) |
| Pola brief yang tetap dipakai (override R-37 tercatat) | Bento grid fitur, cara kerja 3 langkah, orb shader testimoni, gradien primary→accent-2→accent di shader |
| Mode Demo | Route `/demo` minimal dengan data contoh berlabel, sumber screenshot, rekaman, dan potongan UI bento |
| Kalkulator | Rumus disusun sendiri, asumsi tampil di UI, `POST /api/public/leak-estimate` |

## Penyimpangan dari brief (dan alasannya)

- `?raw` import GLSL diganti aturan loader (`*.glsl` → string) di `next.config.ts`, karena Next tidak mendukung `?raw` bawaan.
- Endpoint jadi `/api/public/leak-estimate` (route handler Next), bukan backend terpisah.
- Landing lama tidak ada, jadi `/landing-lama` tidak dibuat.
- Token tambahan karena kontras: `primary-text` #7C9CFF (tautan di latar gelap, 7,55:1; `primary` hanya 3,36:1), `ink-muted` #475569 (teks pendukung di `paper`, 7,07:1).
- Gerak yang berjalan > 5 detik (shader, marquee, auto-advance testimoni) dapat satu kontrol "Jeda gerak" global (R-39, WCAG 2.2.2).
- `DEMO_VIDEO_ID` kosong sampai video YouTube ada: tombol "Tonton demo lengkap" tampil dengan label "Segera" dan modal menjelaskan statusnya.

## Section dan komponen

1. Nav: `sections/Nav.tsx`
2. Hero: `sections/Hero.tsx`, `components/BrowserFrame.tsx`, shader `terrain`
3. Sumber data: `sections/Sources.tsx` (marquee CSS)
4. Video demo: `sections/DemoVideo.tsx`, `components/ChapterList.tsx`, `components/YouTubeFacade.tsx`
5. Fitur bento: `sections/Features.tsx`, `components/SpotlightCard.tsx`, potongan UI dari `src/features/demo/ui/*`
6. Cara kerja + kalkulator: `sections/HowItWorks.tsx`, `components/LeakCalculator.tsx`
7. Dampak: `sections/Impact.tsx`, `components/CountUp.tsx` (angka dihitung dari `src/features/demo/data.ts`)
8. Testimoni Orbit: `sections/Testimonials.tsx`, `components/OrbitRing.tsx`, shader `orb`
9. Pricing: `sections/Pricing.tsx`, `components/PriceToggle.tsx`
10. FAQ: `sections/Faq.tsx`
11. CTA akhir + footer: `sections/FinalCta.tsx`, `sections/Footer.tsx`

Shader: `shaders/ShaderCanvas.tsx` (OGL), `shaders/ShaderHost.tsx` (penjaga satu konteks aktif), `shaders/useWebGLSupport.ts`.

## Dependensi baru

`next`, `react`, `react-dom`, `ogl`, `motion`, `tailwindcss` + `@tailwindcss/postcss`, `@fontsource-variable/geist`, `@fontsource-variable/geist-mono`, `raw-loader` (dev). QA: `@playwright/test`, `ffmpeg-static` (karena ffmpeg tidak terpasang), `@next/bundle-analyzer`.

## Risiko performa

- Runtime Next.js sendiri (~45-60 KB gzip framework + router) ikut dihitung di anggaran 150 KB. Dilaporkan terpisah.
- Dua shader (terrain + orb) tapi satu konteks: `ShaderHost` mencopot canvas yang tidak terlihat, yang paling terlihat menang.
- `motion` hanya dipakai untuk hero + flatten frame + orbit; `useScroll` lazy di client.
- Video: target ≤ 3 MB, `preload="metadata"`, putar hanya saat terlihat.

## Urutan kerja

token + font → ShaderCanvas + fallback → hero → /demo → video demo → fitur → pricing → testimoni orbit → sisanya → polish → QA (lint, typecheck, build, screenshot 390/1440, Lighthouse).
