# Arus

Dua bagian dalam satu aplikasi Next.js:

- **Landing + Mode Demo** (`/`, `/demo`): halaman publik Arus dengan data contoh.
- **Arus Stok** (`/masuk`, `/dasbor`, `/stok`, `/permintaan`, `/resep`, …): stok gudang, permintaan pembelian, dan resep/HPP F&B, dengan hak akses per role (manajer, gudang, purchasing). Kebutuhan lengkap di [`docs/prd.md`](docs/prd.md).

## Struktur

```
docs/
  prd.md                    kebutuhan produk Arus Stok
  deploy.md                 deploy gratis Supabase + Vercel
  rencana-landing-v3.md     catatan landing
  audit/                    audit desain
supabase/
  migrations/               skema, RLS, fungsi RPC (urut waktu, jangan edit yang sudah jalan)
  seed.sql                  data contoh F&B
frontend/                   aplikasi Next.js (Root Directory di Vercel)
  src/
    app/                    route saja
      (app)/                halaman yang butuh login; actions.ts di samping page yang memakainya
      masuk/                login
      demo/  api/  …        landing, Mode Demo, endpoint publik
    features/
      landing/              section, komponen, dan CSS landing
      demo/                 data dan UI Mode Demo
    components/app/         komponen bersama aplikasi (form, badge, header)
    lib/                    auth, klien Supabase, query, HPP, format
    styles/app.css          gaya aplikasi (token warna dari features/landing)
    proxy.ts                refresh sesi, arahkan tamu ke /masuk
  scripts/                  test-db, seed-users, QA landing
  public/landing-v3/        aset landing (path URL dipertahankan)
```

## Perintah

```bash
pnpm install
pnpm dev                                  # http://localhost:3000
pnpm --filter frontend test:db            # tes RLS + alur di Postgres lokal (PGlite)
cd frontend && node --env-file=.env.local --import tsx e2e/stok-roles.ts http://localhost:3123
                                          # tes 3 role di browser (app jalan + akun demo; menulis data uji)
pnpm --filter frontend seed:users         # buat 3 akun demo, baca frontend/.env.local
pnpm lint && pnpm typecheck && pnpm build
```

Variabel lingkungan: lihat `frontend/.env.example`.
