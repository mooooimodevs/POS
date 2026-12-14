# Deploy gratis: Supabase + Vercel

Arus Stok butuh dua layanan:

| Bagian | Layanan | Paket gratis |
|---|---|---|
| Database, login, aturan akses (RLS) | Supabase | Free |
| Aplikasi Next.js | Vercel | Hobby |

Waktu yang dibutuhkan: sekitar 20 menit.

## Batasan paket gratis

Cek dulu sebelum dipakai klien:

- **Vercel Hobby hanya untuk pemakaian non-komersial.** Untuk demo ke calon klien masih aman. Kalau perusahaan sudah memakainya untuk operasional, pindah ke Vercel Pro, atau ke host lain yang paket gratisnya boleh dipakai komersial (misalnya Netlify). Cek ketentuan terbaru di masing-masing layanan.
- **Project Supabase Free di-pause kalau tidak dipakai sekitar 1 minggu.** Bisa dinyalakan lagi dari dashboard, dan datanya tetap ada.
- **Supabase Free tidak punya backup otomatis harian.** Ekspor data secara berkala, atau naik ke Pro saat data asli sudah masuk.

## 1. Buat project Supabase

1. Daftar di supabase.com, lalu klik **New project**. Pilih region **Southeast Asia (Singapore)**.
2. Buka **SQL Editor**. Jalankan semua file di `supabase/migrations/` satu per satu, urut nama file (tempel isinya, klik **Run**):
   `20261212000000_arus_stok.sql`, `20261212010000_api_grants.sql`, `20261212020000_profile_sync.sql`.
   Project Supabase baru tidak memberi izin tabel otomatis, jadi file `api_grants` wajib.
3. Masih di SQL Editor, tempel isi `supabase/seed.sql` lalu **Run**. Langkah ini mengisi data contoh F&B: 15 bahan, 3 supplier, 3 permintaan, dan 5 menu. Lewati langkah ini kalau mau mulai kosong.
4. Buka **Authentication → Sign In / Providers**, lalu matikan **Allow new users to sign up**. Akun hanya dibuat oleh manajer. Kalau opsi ini lupa dimatikan pun, akun yang mendaftar sendiri tetap tidak mendapat akses, karena role hanya bisa diisi lewat server.
5. Buka **Project Settings → API Keys**, lalu catat tiga nilai ini:
   - Project URL
   - Publishable key (atau `anon` key)
   - Secret key (atau `service_role` key). **Rahasia, jangan dibagikan.**

## 2. Buat akun pertama

Dari komputer lokal, di folder repo:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=sb_secret_xxx \
DEMO_PASSWORD='ganti-dengan-sandi-kuat' \
pnpm --filter frontend seed:users
```

Perintah ini membuat tiga akun: `manajer@takar-demo.test`, `gudang@takar-demo.test`, dan `purchasing@takar-demo.test`. Untuk domain email lain, isi `DEMO_EMAIL_DOMAIN`.

Akun berikutnya dibuat oleh manajer dari halaman **Pengguna** di aplikasi.

## 3. Deploy ke Vercel

1. Push repo ke GitHub.
2. Di vercel.com, klik **Add New → Project**, lalu import repo ini.
3. Isi **Root Directory** dengan `frontend`. Framework terdeteksi otomatis sebagai Next.js.
4. Di **Environment Variables**, isi tiga variabel (lihat `frontend/.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: publishable/anon key
   - `SUPABASE_SERVICE_ROLE_KEY`: secret/service_role key
5. Klik **Deploy**.
6. Buka `https://<project>.vercel.app/masuk`, lalu masuk dengan salah satu akun demo.

## 4. Coba alurnya

1. Masuk sebagai **gudang**. Buka **Stok**, lalu klik **Ajukan … bahan yang kurang**, dan ajukan permintaan.
2. Masuk sebagai **purchasing**. Buka permintaan tadi, pilih supplier, isi harga, lalu klik **Simpan pesanan**. Setelah itu klik **Tandai sudah dipesan**, lalu **Tandai dikirim**.
3. Masuk lagi sebagai **gudang**. Buka permintaan itu dan klik **Terima barang**. Stok di gudang bertambah.
4. Masuk sebagai **manajer**. Buka **Resep & HPP**. HPP ikut berubah mengikuti harga rata-rata yang baru.

Yang perlu terlihat berbeda per role:

- Gudang tidak melihat harga, supplier, maupun menu Resep.
- Purchasing melihat harga, tetapi tidak melihat Resep.

## Jalankan lokal

```bash
cp frontend/.env.example frontend/.env.local   # lalu isi nilainya
pnpm install
pnpm dev                                        # http://localhost:3000/masuk
pnpm --filter frontend test:db                  # tes RLS dan alur di Postgres lokal (PGlite)
```

## Mengubah skema

Untuk perubahan database, tambahkan file migrasi baru di `supabase/migrations/`. Jangan mengedit file migrasi lama yang sudah dijalankan. Setiap ada perubahan, jalankan `test:db`.

## Akun demo di halaman Masuk

Tombol "Coba dengan akun demo" muncul di `/masuk` kalau dua variabel ini diisi di Vercel (Settings, Environment Variables):

- `DEMO_LOGIN` = `1`
- `DEMO_PASSWORD` = kata sandi yang sama dengan yang dipakai `seed:users`

Kata sandi tidak pernah dikirim ke browser. Akun demo tidak bisa membuat atau mengubah pengguna.
Jalankan juga `supabase/migrations/20261214000000_demo_names.sql` di SQL Editor supaya nama supplier di data demo rapi.
