# PRD: Arus Stok, modul gudang, purchasing, dan resep untuk POS F&B

| | |
|---|---|
| Status | Draf 2, Q1 dan Q2 sudah diputuskan |
| Tanggal | 12 Desember 2026 |
| Repo | `tambal` (branch `feat/landing-v3`) |
| Produk dasar | Arus, analitik kebocoran untuk usaha F&B |

---

## 1. Latar belakang

### 1.1 Kondisi project sekarang

Arus saat ini adalah **prototipe frontend**. Yang sudah ada:

- Landing page v3 (`frontend/src/features/landing/`), pricing, FAQ, testimoni placeholder.
- Mode Demo (`/demo`) dengan data karangan berlabel: Peta Kebocoran, Radar Shift, Untung Riil per Channel, Cek Promo, Papan Basi + Saran Produksi.
- Satu endpoint: `POST /api/public/leak-estimate` (kalkulator estimasi kebocoran).
- Stack: Next.js 16 (App Router), React 19, TypeScript strict, Tailwind v4, monorepo pnpm.

Yang **belum ada**: database, login, role, data sungguhan, integrasi POS. Halaman `/masuk` masih menulis "Akun belum dibuka".

Artinya modul baru ini dibangun hampir dari nol di sisi backend. Yang bisa dipakai ulang: shell Next.js, design token, komponen UI, pola format rupiah (`src/features/demo/format.ts`), dan konsep yang sudah ada di demo (stok hampir basi, HPP per menu, porsi melebihi resep).

### 1.2 Kebutuhan calon klien

Perusahaan F&B ingin satu sistem untuk:

1. Melihat stok bahan di gudang.
2. Melihat stok yang sedang diproses purchasing.
3. Melihat stok yang sedang dalam pengiriman ke kantor/outlet.
4. Gudang bisa mengajukan permintaan pembelian bila stok kurang.
5. Manajer bisa melihat resep tiap menu, bahan dan bumbunya, serta harga per bahan dan HPP per menu.
6. Resep dan HPP **tidak boleh** terlihat oleh tim gudang dan tim purchasing.
7. Harga bahan boleh terlihat oleh purchasing (untuk negosiasi dan membuat pesanan), tetapi **tidak** oleh tim gudang.
8. Purchasing bisa memproses dan mengubah pesanan.

Sistem ini nantinya terhubung dengan POS.

---

## 2. Tujuan dan bukan tujuan

### Tujuan

- **G1.** Satu sumber kebenaran untuk posisi stok: di gudang, dalam proses beli, dalam pengiriman.
- **G2.** Alur permintaan pembelian dari gudang ke purchasing yang tercatat dan bisa dilacak statusnya.
- **G3.** Manajer tahu HPP tiap menu dari resep dan harga bahan terbaru.
- **G4.** Data harga dan resep terlindungi per role, dijaga di server, bukan hanya disembunyikan di tampilan.
- **G5.** Fondasi untuk menghubungkan penjualan POS ke pemotongan stok otomatis (fase lanjutan).

### Bukan tujuan (versi pertama)

- Membuat aplikasi kasir/POS sendiri. Versi pertama menerima data dari POS yang dipakai klien.
- Akuntansi lengkap (jurnal, hutang dagang, pajak).
- Portal supplier.
- Multi-gudang dan transfer antar cabang (masuk fase 4).

---

## 3. Pengguna dan role

| Role | Siapa | Kebutuhan utama |
|---|---|---|
| **Manajer** | Pemilik, manajer operasional, manajer outlet | Gambaran penuh: stok, nilai stok, harga bahan, resep, HPP, status pembelian dan pengiriman |
| **Gudang** | Kepala gudang, staf gudang | Tahu stok di gudang, minta barang saat kurang, tahu barang yang sedang dibeli dan dalam perjalanan, mencatat barang masuk |
| **Purchasing** | Staf pembelian | Dashboard antrean permintaan dari gudang, memproses dan mengubah pesanan, melihat dan mengisi harga beli bahan, mengisi status pengiriman |
| **Admin sistem** (tambahan usulan) | Manajer atau IT klien | Mengelola akun pengguna dan role |

> Catatan: role Admin tidak disebut di kebutuhan, tetapi seseorang harus bisa membuat akun dan memberi role. Usulan default: Manajer sekaligus Admin.

---

## 4. Matriks hak akses

Legenda: ✅ lihat dan ubah · 👁 lihat saja · ❌ tidak ada akses

| Data / aksi | Manajer | Gudang | Purchasing |
|---|---|---|---|
| Daftar bahan (nama, satuan, kategori) | ✅ | 👁 | 👁 |
| Jumlah stok di gudang | 👁 | ✅ (stok opname, penyesuaian) | 👁 |
| Jumlah stok dalam proses purchasing | 👁 | 👁 | 👁 |
| Jumlah stok dalam pengiriman | 👁 | 👁 | 👁 |
| Buat permintaan pembelian (PR) | ✅ | ✅ | ❌ |
| Setujui PR | ✅ (bila aturan persetujuan aktif) | ❌ | ❌ |
| Proses PR jadi pesanan (PO), ubah dan batalkan pesanan | 👁 | ❌ | ✅ |
| Input status pengiriman (resi, ETA) | 👁 | ❌ | ✅ |
| Catat barang diterima | 👁 | ✅ | ❌ |
| **Harga bahan** (harga beli terakhir, rata-rata, riwayat per supplier) | ✅ | ❌ | 👁 |
| **Harga beli di pesanan (PO)** | ✅ | ❌ | ✅ |
| **Nilai stok dalam rupiah** | 👁 | ❌ | 👁** |
| **Resep, komposisi bahan dan bumbu** | ✅ | ❌ | ❌ |
| **HPP per menu, harga jual, margin** | ✅ | ❌ | ❌ |
| Kelola pengguna | ✅ (sebagai Admin) | ❌ | ❌ |
| Log audit | 👁 | ❌ | ❌ |

Purchasing bisa mengubah pesanan (Q1) dan melihat harga bahan (Q2), diputuskan klien 12 Desember 2026.

\*\* Purchasing sudah melihat jumlah stok dan harga bahan, jadi nilai stok bisa dihitung sendiri. Menyembunyikannya tidak melindungi apa pun, maka ditampilkan.

### Aturan keamanan wajib

1. **Filter di server.** Kolom harga dan nilai stok tidak dikirim sama sekali ke browser untuk role Gudang. Resep, HPP, harga jual, dan margin tidak dikirim untuk role Gudang dan Purchasing. Menyembunyikan dengan CSS atau kondisi di komponen tidak cukup, karena data tetap bisa dibaca dari network tab.
2. **Data sensitif di tabel terpisah** dengan aturan akses baris (Row Level Security) di database: harga bahan (`item_costs`, `purchase_prices`) untuk Manajer + Purchasing; resep dan menu (`recipes`, `menu_items`) untuk Manajer saja. Kebocoran satu query API tidak membuka data tersebut.
3. **Ekspor ikut aturan role.** Ekspor CSV/PDF memakai query yang sama dengan tampilan.
4. **Log audit** untuk perubahan harga, resep, penyesuaian stok, dan perubahan role.

---

## 5. Konsep stok

Satu bahan punya empat angka posisi:

| Status | Arti | Bertambah saat | Berkurang saat |
|---|---|---|---|
| **Di gudang** (on hand) | Fisik ada di gudang | Barang diterima, penyesuaian plus | Dipakai produksi/terjual via resep, rusak/basi, penyesuaian minus |
| **Dalam proses purchasing** (on order) | Sudah diminta/dipesan, belum dikirim supplier | PR disetujui atau PO dibuat | Supplier mengirim (pindah ke dalam pengiriman), PO batal |
| **Dalam pengiriman** (in transit) | Sudah dikirim supplier, belum sampai | Purchasing menandai "dikirim" | Gudang mencatat barang diterima |
| **Proyeksi** | Di gudang + proses + pengiriman | (turunan) | (turunan) |

Proyeksi dipakai untuk saran beli supaya gudang tidak mengajukan ulang barang yang sudah dalam perjalanan.

### Ledger, bukan angka yang ditimpa

Stok disimpan sebagai **catatan mutasi** (`stock_movements`), dan angka di gudang dihitung dari jumlah mutasi. Setiap perubahan punya sumber (penerimaan, opname, pemakaian resep, rusak) dan pelaku. Ini yang memungkinkan audit dan analisis selisih stok, yang juga inti nilai Arus (menemukan kebocoran).

### Satuan

F&B butuh konversi satuan. Contoh: beli beras per karung 25 kg, simpan per kg, resep per gram. Setiap bahan punya satu **satuan dasar** dan daftar konversi (karung → kg → gram, ikat → gram perkiraan).

---

## 6. Alur utama

### 6.1 Permintaan pembelian (gudang → purchasing → gudang)

```
Gudang lihat stok di bawah batas minimum
  → Gudang buat PR (bahan, jumlah, kebutuhan tanggal, catatan)
  → [opsional] Manajer setujui PR (mis. bila di atas batas nilai)
  → Purchasing terima di dashboard, pilih supplier, isi harga beli,
      ubah status: Diproses → Dipesan ke supplier
      (stok tampil sebagai "dalam proses purchasing")
  → Purchasing bisa mengubah pesanan (jumlah, supplier, harga) atau
      membatalkannya selama belum dikirim; setiap perubahan masuk log audit
  → Purchasing tandai Dikirim + ETA + nomor resi/surat jalan
      (stok tampil sebagai "dalam pengiriman")
  → Gudang terima barang, cek jumlah, catat penerimaan
      (penerimaan sebagian didukung; sisa tetap "dalam pengiriman")
  → Stok di gudang bertambah, PR selesai
```

Status PR: `Draf → Diajukan → (Disetujui | Ditolak) → Diproses → Dipesan → Dikirim → Diterima sebagian → Selesai`, plus `Dibatalkan`.

### 6.2 Resep dan HPP (manajer)

```
Manajer buat menu (mis. Nasi ayam bakar)
  → Tambah baris resep: bahan, jumlah, satuan, susut/yield %
  → Bumbu racikan bisa jadi sub-resep (mis. Bumbu bakar dipakai di 5 menu)
  → Sistem hitung HPP = Σ (jumlah ÷ yield × harga per satuan dasar)
  → Manajer isi harga jual per channel → lihat margin
```

Harga per satuan dasar memakai **rata-rata tertimbang** dari penerimaan barang (usulan default), dengan opsi melihat harga beli terakhir. Bila harga bahan naik, HPP semua menu yang memakainya ikut berubah, dan manajer bisa melihat menu mana yang marginnya turun paling banyak.

### 6.3 Stok opname (gudang)

Gudang menghitung fisik, sistem menampilkan selisih terhadap angka sistem. Untuk Gudang selisih tampil dalam **jumlah**. Untuk Manajer dan Purchasing selisih juga tampil dalam **rupiah**.

### 6.4 Integrasi POS (fase 3)

```
Penjualan di POS (menu × jumlah)
  → Sistem pecah ke bahan lewat resep
  → Stok di gudang/outlet berkurang otomatis (pemakaian teoretis)
  → Bandingkan dengan opname (pemakaian aktual)
  → Selisih = kebocoran: porsi berlebih, basi, hilang
```

Bagian ini menyambung langsung ke fitur Arus yang sudah ada di demo ("Porsi melebihi resep", "Papan Basi").

---

## 7. Kebutuhan fungsional

Prioritas: **P0** wajib di MVP · **P1** penting, setelah MVP · **P2** nanti

### Autentikasi dan role
- **F-01 (P0)** Login email + kata sandi, sesi aman, logout.
- **F-02 (P0)** Satu pengguna satu role. Admin bisa membuat, menonaktifkan, dan mengganti role pengguna.
- **F-03 (P0)** Semua endpoint memeriksa role di server.
- **F-04 (P1)** Login dengan nomor HP/OTP untuk staf gudang.

### Master data
- **F-10 (P0)** Kelola bahan: nama, SKU, kategori (bahan baku, bumbu, kemasan), satuan dasar, stok minimum.
- **F-11 (P0)** Konversi satuan per bahan.
- **F-12 (P0)** Kelola supplier (nama, kontak). Dilihat Manajer dan Purchasing.
- **F-13 (P1)** Impor bahan dari Excel/CSV.

### Stok
- **F-20 (P0)** Halaman stok: daftar bahan dengan kolom di gudang, dalam proses, dalam pengiriman, proyeksi. Filter kategori, cari, tanda "di bawah minimum".
- **F-21 (P0)** Kolom harga dan nilai rupiah untuk Manajer dan Purchasing, tidak untuk Gudang.
- **F-22 (P0)** Riwayat mutasi per bahan.
- **F-23 (P0)** Catat barang keluar/rusak/basi dengan alasan.
- **F-24 (P1)** Stok opname dengan selisih.
- **F-25 (P1)** Tanggal kedaluwarsa per penerimaan (batch) dan peringatan hampir basi.

### Permintaan pembelian
- **F-30 (P0)** Gudang membuat PR dengan banyak baris bahan.
- **F-31 (P0)** Saran jumlah beli = stok minimum − proyeksi (bisa diubah).
- **F-32 (P0)** Dashboard Purchasing: antrean PR per status, umur PR, PR terlambat dari tanggal kebutuhan.
- **F-33 (P0)** Purchasing memproses PR jadi pesanan: pilih supplier, isi harga beli, ubah jumlah, ubah status, batalkan sebelum dikirim, isi ETA dan nomor surat jalan.
- **F-37 (P0)** Purchasing melihat harga bahan: harga terakhir, rata-rata, dan riwayat harga per supplier.
- **F-34 (P0)** Gudang mencatat penerimaan, termasuk sebagian dan barang ditolak.
- **F-35 (P1)** Persetujuan Manajer berdasarkan batas nilai.
- **F-36 (P1)** Notifikasi status (in-app, lalu WhatsApp/email).

### Resep dan HPP (Manajer saja)
- **F-40 (P1)** Kelola menu dan resep, termasuk sub-resep bumbu.
- **F-41 (P1)** Harga bahan otomatis dari harga pesanan yang diterima + koreksi manual oleh Manajer.
- **F-42 (P1)** HPP per menu, margin per channel, riwayat perubahan HPP.
- **F-43 (P2)** Simulasi: "kalau harga cabai naik 30%, HPP menu mana yang terdampak".

### Dashboard Manajer
- **F-50 (P0)** Ringkasan: jumlah bahan di bawah minimum, PR terbuka, pengiriman hari ini.
- **F-51 (P1)** Nilai stok total, nilai dalam pengiriman, 10 bahan dengan nilai terbesar.

### POS
- **F-60 (P2)** Terima data penjualan dari POS (API atau impor file).
- **F-61 (P2)** Pemotongan stok otomatis via resep.
- **F-62 (P2)** Laporan pemakaian teoretis vs aktual.

---

## 8. Kebutuhan non-fungsional

| Area | Target |
|---|---|
| Keamanan | Filter data per role di server + RLS di database; HTTPS; kata sandi di-hash; log audit |
| Perangkat | Gudang dipakai di HP/tablet (lebar 390 px ke atas), tombol besar, bisa dipakai satu tangan |
| Koneksi | Tahan sinyal lemah di gudang: form penerimaan menyimpan draf lokal dan mengirim ulang saat online (P1) |
| Kinerja | Halaman stok < 2 detik untuk 2.000 bahan |
| Lokal | Bahasa Indonesia, format Rp dan tanggal Indonesia, zona waktu WIB/WITA/WIT per lokasi |
| Data | Backup harian; ekspor data milik klien kapan saja |
| Aksesibilitas | Mengikuti standar yang sudah dipakai landing (kontras, fokus keyboard) |

---

## 9. Model data (ringkas)

```
users            (id, nama, email, role, aktif)
items            (id, sku, nama, kategori, satuan_dasar, stok_minimum)
unit_conversions (item_id, satuan, faktor_ke_dasar)
suppliers        (id, nama, kontak)
stock_movements  (id, item_id, qty_dasar, tipe, sumber_id, user_id, waktu, catatan)
                   tipe: terima | keluar | rusak | opname | pakai_resep
purchase_requests      (id, nomor, dibuat_oleh, status, tgl_butuh, catatan)
purchase_request_lines (pr_id, item_id, qty, satuan, qty_diterima)
shipments        (id, pr_id, supplier_id, status, eta, no_surat_jalan)
goods_receipts   (id, shipment_id, diterima_oleh, waktu)

-- Manajer + Purchasing (RLS)
item_costs       (item_id, harga_per_satuan_dasar, metode, berlaku_sejak)
purchase_prices  (pr_line_id, supplier_id, harga_beli, diubah_oleh, waktu)

-- hanya Manajer (RLS)
menu_items       (id, nama, harga_jual)
recipes          (menu_id, item_id | sub_recipe_id, qty, satuan, yield_pct)

audit_log        (id, user_id, aksi, tabel, data_lama, data_baru, waktu)
```

Angka "dalam proses" dan "dalam pengiriman" dihitung dari PR dan shipment yang terbuka. Angka "di gudang" dihitung dari `stock_movements`.

---

## 10. Rekomendasi teknis

| Lapisan | Usulan | Alasan |
|---|---|---|
| Frontend | Next.js 16 yang sudah ada, route baru di `/app` (mis. `src/app/(app)/stok`, `/permintaan`, `/resep`) | Pakai ulang token, komponen, dan tooling |
| Database | PostgreSQL | Relasional, cocok untuk ledger stok dan resep |
| Auth + akses | Supabase (Postgres + Auth + Row Level Security) | RLS menjaga harga dan resep di level database, bukan hanya di kode API |
| Alternatif | Postgres + Drizzle + Auth.js, role dicek di server action | Bila klien butuh hosting sendiri |
| API | Server actions / route handler Next.js; API publik terpisah untuk POS di fase 3 | Satu deployment untuk MVP |
| Test | Test otomatis per role: respons API untuk Gudang tidak berisi kolom harga; untuk Gudang dan Purchasing tidak berisi resep, HPP, harga jual | Kebocoran harga dan resep adalah risiko utama |

Landing dan Mode Demo tetap berjalan terpisah dari aplikasi yang butuh login.

---

## 11. Rencana bertahap

Estimasi untuk 1–2 developer, belum termasuk waktu menunggu keputusan klien. Dikonfirmasi ulang setelah Fase 0.

| Fase | Isi | Hasil | Estimasi |
|---|---|---|---|
| **0. Discovery** | Jawab pertanyaan terbuka, kumpulkan contoh data asli (daftar bahan, resep, alur PR saat ini), wireframe 3 dashboard | PRD final + desain disetujui | 1–2 minggu |
| **1. MVP stok + permintaan** | F-01–03, F-10–12, F-20–23, F-30–34, F-50 | Gudang dan Purchasing bisa bekerja harian; Manajer melihat posisi stok | 4–6 minggu |
| **2. Resep + harga** | F-35, F-40–42, F-51, F-24–25 | Manajer melihat HPP dan margin; harga terlindungi | 3–4 minggu |
| **3. Integrasi POS** | F-60–62, notifikasi | Stok terpotong otomatis, laporan selisih/kebocoran | 3–5 minggu, tergantung POS klien |
| **4. Skala** | Multi-gudang/outlet, transfer, portal supplier, F-43 | Siap untuk banyak cabang | Menyusul |

### Pilot

Fase 1 diuji di **satu gudang klien selama 2 minggu** dengan data asli sebelum fase 2 dimulai. Kriteria lanjut: lihat bagian 13.

---

## 12. Pertanyaan terbuka untuk klien

Ini yang perlu dijawab sebelum desain final. Jawaban default dipakai bila belum ada keputusan.

| # | Pertanyaan | Default sementara |
|---|---|---|
| ~~Q1~~ | Apakah purchasing hanya memantau atau juga mengubah pesanan? | **Diputuskan:** purchasing bisa memproses, mengubah, dan membatalkan pesanan serta mengisi pengiriman. Tidak membuat PR, tidak melihat resep |
| ~~Q2~~ | Apakah purchasing boleh melihat harga? | **Diputuskan:** purchasing melihat dan mengisi harga beli bahan. Resep, HPP, harga jual, margin tetap khusus Manajer |
| **Q11** | Apakah purchasing boleh mengubah pesanan yang sudah dikirim supplier (mis. koreksi harga di faktur), atau hanya sebelum dikirim? | Hanya sebelum dikirim; setelah itu koreksi oleh Manajer |
| **Q3** | Apakah PR butuh persetujuan Manajer? Semua, atau di atas nilai tertentu? | Tanpa persetujuan di MVP |
| **Q4** | Berapa gudang dan outlet? "Kantor ini" satu lokasi atau banyak? | Satu gudang, satu lokasi penerimaan |
| **Q5** | POS apa yang dipakai sekarang, dan apakah ada API atau ekspor data? | Belum diintegrasikan sampai fase 3 |
| **Q6** | Apakah stok dicatat per batch dengan tanggal kedaluwarsa? | Tanpa batch di MVP |
| **Q7** | Metode harga: rata-rata tertimbang atau harga terakhir? | Rata-rata tertimbang |
| **Q8** | Apakah Manajer outlet dan Pemilik perlu dibedakan (mis. manajer outlet tidak lihat margin)? | Satu role Manajer |
| **Q9** | Data harus disimpan di server sendiri atau boleh cloud? | Cloud (Supabase, region Singapura) |
| **Q10** | Berapa jumlah pengguna dan jumlah bahan aktif? | ≤ 30 pengguna, ≤ 2.000 bahan |

---

## 13. Ukuran keberhasilan

| Metrik | Target setelah 1 bulan pilot |
|---|---|
| PR dibuat lewat sistem (bukan chat/kertas) | ≥ 90% |
| Selisih stok sistem vs opname | Turun dari baseline klien (diukur di Fase 0) |
| Waktu rata-rata PR diajukan → barang diterima | Terukur, lalu turun |
| Kejadian kehabisan bahan (stockout) | Turun dari baseline |
| Kebocoran data harga ke role tanpa akses | 0, dibuktikan test otomatis |
| HPP tersedia untuk menu aktif (fase 2) | 100% menu aktif |

---

## 14. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Harga bocor ke Gudang, atau resep/HPP bocor ke Gudang/Purchasing | Tinggi, resep adalah rahasia dagang | Filter server + RLS + test per role + log audit |
| Purchasing mengubah harga pesanan tanpa jejak | Sedang, HPP ikut berubah | Riwayat harga per pesanan (`purchase_prices`), log audit, Manajer melihat perubahan harga di dashboard |
| Data awal (bahan, resep, satuan) berantakan | Angka stok dan HPP salah sejak awal | Fase 0 khusus membersihkan data; template impor; opname awal sebagai saldo pembuka |
| Staf gudang tidak mencatat penerimaan | Stok sistem tidak sesuai fisik | Form cepat di HP, bisa offline, dashboard selisih untuk Manajer |
| POS klien tidak punya API | Fase 3 tertunda | Mulai dengan impor file harian |
| Scope melebar ke akuntansi/POS penuh | Jadwal molor | Bukan tujuan tertulis di bagian 2; perubahan lewat persetujuan |
| Prototipe sekarang tanpa backend | Semua lapisan data dibangun baru | Diperhitungkan di estimasi Fase 1 |

---

## 15. Langkah berikutnya

1. Kirim PRD ini ke calon klien, jadwalkan sesi untuk menjawab Q3–Q11.
2. Minta contoh data: daftar bahan, 5–10 resep, contoh PR/PO yang berjalan sekarang.
3. Buat wireframe dashboard Manajer, Gudang, Purchasing.
4. Tetapkan stack (Supabase atau self-host) setelah jawaban Q9.
5. Mulai Fase 1.

---

## 16. Status implementasi (12 Desember 2026, branch `feat/arus-stok`)

| Area | Status | Lokasi |
|---|---|---|
| Skema, RLS per role, RPC alur pembelian | Selesai, 43 tes lulus (`pnpm --filter frontend test:db`) | `supabase/migrations/` |
| Login, role, kelola pengguna (F-01–03) | Selesai | `/masuk`, `/pengguna` |
| Master bahan, satuan, supplier (F-10–12) | Selesai | `/bahan`, `/supplier` |
| Stok, mutasi, keluar/rusak, opname (F-20–24) | Selesai | `/stok`, `/stok/[id]` |
| Permintaan, ubah pesanan, harga, kirim, terima sebagian (F-30–34, F-37) | Selesai | `/permintaan` |
| Dasbor manajer dan purchasing (F-50–51) | Selesai | `/dasbor` |
| Resep, sub-resep, HPP, food cost (F-40–42) | Selesai | `/resep` |
| Login OTP (F-04), impor Excel (F-13), batch kedaluwarsa (F-25), persetujuan manajer (F-35), notifikasi (F-36), simulasi harga (F-43), integrasi POS (F-60–62), draf offline | Belum | — |

Panduan deploy: `docs/deploy.md`.
