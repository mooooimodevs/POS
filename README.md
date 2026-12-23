# Pulau Rempah

Game petualangan 3D di browser (Next.js + three.js): jelajahi pulau, cari lima bahan, lalu masak nasi goreng.

Web Takar ada di folder terpisah, `C:\manufaktur`.

## Struktur

```
frontend/
  src/app/              halaman game di /
  src/features/game/    mesin game, karakter, dunia, bos, UI
  public/game/          model .glb terkompresi, hasil `pnpm models`; jangan disunting langsung
  assets-src/           skrip Blender pembuat model; perintah ekspor ada di dalam file
  assets-src/models/    model mentah dari Blender
```

## Perintah

```bash
pnpm install
pnpm dev                                  # http://localhost:3101
pnpm lint && pnpm typecheck && pnpm build
```

Setelah membangun ulang model di Blender, jalankan `pnpm models` dari folder `frontend` untuk mengompresnya.

## Bos

- Naga Es: pulau barat laut, `dragon.ts`.
- Ratu Catur: papan 8x8 di tenggara, `chess.ts`. Nyawa, batas terpental, dan lama kebangkitan ada di `CHESS`; kecepatan dan damage tiap bidak ada di `MOVES`.

## Performa

- Empat tingkat grafis ada di menu. Isinya diatur di `graphics.ts`. Tanpa pilihan pemain, game menebak dari perangkat lalu turun sendiri kalau fps kurang.
- Buka `http://localhost:3101/?profil` untuk melihat fps, waktu CPU dan GPU, draw call, segitiga, dan memori.
- Naga dan bidak catur baru diunduh saat pemain mendekati pulaunya; tiga karakter lain diunduh saat menu terbuka.
