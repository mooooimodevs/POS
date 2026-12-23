# PRD: Pulau Rempah

| | |
|---|---|
| Produk | Pulau Rempah, game petualangan aksi 3D di browser |
| Versi dokumen | 1.0, 23 Desember 2026 |
| Status | Bab 1 (nasi goreng) selesai dan bisa dimainkan sampai tamat |
| Situs | https://pulau-rempah.vercel.app |
| Bahasa game | Indonesia |

**Cara membaca.** Bagian 1 sampai 11 menjelaskan game yang sudah jadi; angkanya diambil dari kode. Hal yang belum diputuskan atau belum dibuat diberi tanda **[Usulan]** dan dikumpulkan di bagian 12 sampai 15. Jika angka di dokumen ini berbeda dengan kode, kode yang berlaku dan dokumen ini perlu diperbarui.

## Daftar isi

1. [Ringkasan](#1-ringkasan)
2. [Tujuan dan batasan](#2-tujuan-dan-batasan)
3. [Alur permainan dan cerita](#3-alur-permainan-dan-cerita)
4. [Dunia](#4-dunia)
5. [Kontrol, gerak, dan kamera](#5-kontrol-gerak-dan-kamera)
6. [Karakter](#6-karakter)
7. [Aturan tempur](#7-aturan-tempur)
8. [Musuh](#8-musuh)
9. [Bos](#9-bos)
10. [Antarmuka, suara, dan aksesibilitas](#10-antarmuka-suara-dan-aksesibilitas)
11. [Kebutuhan teknis](#11-kebutuhan-teknis)
12. [Kriteria penerimaan dan pengujian](#12-kriteria-penerimaan-dan-pengujian)
13. [Metrik keberhasilan](#13-metrik-keberhasilan)
14. [Rencana berikutnya](#14-rencana-berikutnya)
15. [Risiko dan keputusan terbuka](#15-risiko-dan-keputusan-terbuka)

---

## 1. Ringkasan

Empat koki, Koki, Candra, Kelam, dan Pelita, jatuh dari angkasa ke sebuah pulau. Misi mereka: membuat semua kuliner yang enak. Resep pertama adalah nasi goreng. Pemain menjelajahi pulau, mengalahkan slime penjaga, mengumpulkan lima bahan, lalu memasak. Alat masak dan bahannya dua kali dicuri: oleh Naga Es, lalu oleh Ratu Catur. Setelah keduanya kalah, nasi goreng matang dan resep mie ayam muncul sebagai pembuka bab berikutnya.

Game berjalan langsung di browser laptop dan HP, tanpa unduhan aplikasi dan tanpa akun.

**Yang membedakan game ini**

- Tema masakan Indonesia: tujuan, item, dan jurus berasal dari dapur.
- Empat karakter yang bisa diganti kapan saja dalam pertarungan.
- Dua bos dengan cara main yang berbeda. Naga Es menguji reaksi; Ratu Catur menguji kemampuan membaca langkah bidak.
- Arena bos baru muncul dari laut saat ceritanya tiba.

## 2. Tujuan dan batasan

### Tujuan

| Kode | Tujuan |
|---|---|
| T1 | Pemain baru paham apa yang harus dilakukan tanpa membaca panduan terpisah. |
| T2 | Cerita punya awal, konflik, dan akhir dalam satu kali main. |
| T3 | Setiap karakter punya alasan untuk dipakai. |
| T4 | Setiap serangan besar bos memberi tanda dan bisa dihindari. |
| T5 | Game bisa dimainkan di laptop tanpa kartu grafis khusus dan di HP. |

### Sasaran pemain **[Usulan]**

- Pemain kasual yang membuka tautan di laptop atau HP dan ingin langsung main.
- Penggemar game aksi petualangan dengan pergantian karakter.
- Orang Indonesia yang akrab dengan bahan dan nama masakannya.

### Di luar cakupan versi ini

- Bab mie ayam yang bisa dimainkan. Saat ini hanya kartu resep "Segera hadir".
- Simpan progres. Menutup atau memuat ulang halaman memulai dari awal.
- Akun, papan skor, multiplayer, pembelian, dan iklan.
- Bahasa selain Indonesia, dukungan gamepad, dan pengaturan ulang tombol.
- Musik latar dan pengisi suara.

## 3. Alur permainan dan cerita

```mermaid
flowchart TD
  A[Menu] --> B[Cutscene 1: jatuh dari angkasa]
  B --> C[Kumpulkan 5 bahan]
  C --> D[Masak di dapur]
  D --> E[Cutscene 2: Naga Es mencuri]
  E --> F[Lawan Naga Es]
  F -->|semua pingsan| F
  F --> G[Cutscene 3: Ratu Catur mencuri]
  G --> H[Lawan Ratu dan Raja Catur]
  H -->|semua pingsan| H
  H --> I[Cutscene 4: nasi goreng matang, resep mie ayam]
  I --> J[Layar akhir]
  J --> A
```

### Tahap (`chapter` di kode)

| Tahap | Tujuan di layar | Selesai jika |
|---|---|---|
| 0 | "Cari telur", dan seterusnya, lalu "Kembali ke dapur" | Lima bahan terkumpul dan pemain memasak di kuali |
| 1 | "Kalahkan Naga Es" | Darah Naga Es habis |
| 2 | "Kalahkan Ratu Catur" | Ratu dan Raja sama-sama tumbang |
| 3 | Layar akhir | Pemain menekan "Main lagi" |

### Cutscene

| No. | Pemicu | Lama | Isi | Keadaan setelahnya |
|---|---|---|---|---|
| 1 | Pertama kali menekan "Mulai main" | 26,5 detik | Empat karakter jatuh dari angkasa. Suara Bintang memberi misi. Mereka mendarat di dapur, lalu Koki dan Pelita menemukan resep nasi goreng. | Pemain mengendalikan Koki di dapur |
| 2 | Memasak dengan lima bahan | 23 detik | Naga Es terbang di atas mereka, membekukan semuanya, lalu membawa pergi kuali dan bahan. Pulau es naik dari laut. | Kuali hilang, arena naga ada |
| 3 | 3,4 detik setelah naga kalah | 21,5 detik | Bayangan muncul, Ratu melompat turun, semuanya terpental. Ratu membawa kuali dan bahan. Papan catur naik dari laut dan tim mendarat di dapur. | Arena ratu ada |
| 4 | 5 detik setelah Ratu dan Raja kalah | 15,4 detik | Bahan masuk kuali, nasi goreng matang, resep mie ayam turun dari langit dengan tulisan "Segera hadir". | Layar akhir |

### Aturan cutscene

- **C1.** Setiap cutscene bisa dilewati: Enter di keyboard, tombol "Lewati" di layar.
- **C2.** Cutscene yang dilewati harus berakhir dengan keadaan yang sama seperti yang ditonton sampai habis.
- **C3.** Jeda menghentikan cutscene; "Lanjut" meneruskannya dari titik yang sama.
- **C4.** Bila model yang dibutuhkan belum selesai diunduh, waktu cutscene menunggu. Adegan tidak boleh tampil tanpa pemerannya.
- **C5.** HUD disembunyikan selama cutscene. Dialog tampil sebagai teks dengan nama pembicara.
- **C6.** Setelah cutscene, semua karakter pulih penuh, efek buruk hilang, pemain berada di dapur, dan kamera menghadap tujuan berikutnya.

### Resep

| Resep | Bahan | Status |
|---|---|---|
| Nasi Goreng | Telur, cabai, bawang, beras, kecap | Selesai |
| Mie Ayam | Mie, ayam, sawi, daun bawang, kecap | Baru kartu resep, "Segera hadir" |

## 4. Dunia

Satu pulau dalam area 280 x 280 meter, dikelilingi laut. Pemain boleh mengambil bahan dalam urutan apa pun.

| Tempat | Posisi (x, z) | Cara mencapai | Penjaga |
|---|---|---|---|
| Dapur | 0, 52 | Titik awal | Tidak ada |
| Telur | 17, 24 | Jalan, padang di utara dapur | Slime hijau, biru |
| Cabai | 48, 6 | Panjat tebing timur | Slime merah, coklat |
| Bawang | 101, -50 | Berenang, atau melayang dari puncak, ke pulau kecil | Slime biru, hijau |
| Beras | -42, 50 | Jalan ke kemah slime di barat dapur | Slime coklat, hijau, merah |
| Kecap | -10, -45 | Naik ke puncak gunung | Raja Slime (biru), merah, coklat |
| Pulau es | -86, -74 | Jalan setapak dari pantai, hanya setelah tahap 1 dimulai | Naga Es |
| Papan catur | 80, 78 | Jalan setapak dari pantai, hanya setelah tahap 2 dimulai | Ratu Catur |

Dua slime lain, hijau dan merah, berkeliaran dekat dapur dan muncul lagi 45 detik setelah kalah. Fungsinya untuk mengisi energi.

### Aturan dunia

- **D1.** Bahan terkunci sampai semua penjaganya kalah, termasuk pecahan slime biru.
- **D2.** Mengambil satu bahan memulihkan 25 darah untuk semua karakter.
- **D3.** Berada dalam 6 meter dari dapur memulihkan 12 darah per detik untuk semua karakter, termasuk yang pingsan.
- **D4.** Pulau bos tidak ada sebelum gilirannya: hanya laut, tanpa benda yang bisa ditabrak dan tanpa titik di peta kecil.
- **D5.** Pulau yang sudah muncul tetap ada sampai permainan diulang.

## 5. Kontrol, gerak, dan kamera

| Aksi | Keyboard dan mouse | Layar sentuh |
|---|---|---|
| Jalan, panjat, renang | W A S D | Tuas kiri |
| Lihat sekitar | Mouse atau tombol panah | Geser layar |
| Serang | Klik kiri atau J | Tombol "Serang" |
| Lompat, melayang | Spasi, tekan lagi di udara | Tombol "Lompat" |
| Lari | Shift | Dorong tuas sampai penuh |
| Jurus | E | Tombol jurus |
| Ulti | Q | Tombol ulti |
| Ganti karakter | 1, 2, 3, 4 | Kartu karakter |
| Ambil, masak | F | Tombol aksi yang muncul saat dekat |
| Jarak kamera | Roda mouse | Otomatis |
| Lewati cerita | Enter | Tombol "Lewati" |
| Jeda | Esc | Tombol "Jeda" |

### Gerak dan tenaga

- Kecepatan: jalan 5,2 m/detik, lari 8,4, melayang 8,5, renang 3,3, renang cepat 5.
- Tenaga maksimum 100. Lari, memanjat, berenang, dan melayang menguranginya; berdiri atau berjalan di darat memulihkannya.
- Tenaga habis saat memanjat: jatuh. Saat melayang: berhenti melayang. Saat berenang: kembali ke tepi dan kehilangan 15 darah, tetapi tidak sampai pingsan.
- Dinding curam tidak bisa dijalani, hanya dipanjat.
- Pelita selalu terbang: ia melewati permukaan air tanpa berenang.

### Kamera

- Kamera orang ketiga yang memendek bila terhalang tanah atau badan naga.
- Jaraknya bertambah saat melawan bos.
- Kamera menengok ke atas saat serangan besar datang dari langit, lalu turun lagi sebelum pemain harus melompat.
- Guncangan layar dimatikan bila perangkat meminta gerak dikurangi.

## 6. Karakter

Setiap karakter punya 100 darah, energi sendiri, dan waktu tunggu sendiri. Pergantian butuh 0,4 detik. Damage di game bervariasi 10% ke atas atau ke bawah dari angka di bawah.

| | Koki | Candra | Kelam | Pelita |
|---|---|---|---|---|
| Peran | Serang jarak dekat, api | Pemanah jarak jauh | Damage dekat terbesar, kutukan | Penyembuh terbang |
| Serangan 1 dan 2 | 15 | 1 panah, 14 | 19 | 1 mantra, 13 |
| Serangan ke-3 | 26 | 3 panah, masing-masing 14 | 32 | 2 mantra, masing-masing 13 |
| Lama satu serangan | 0,46 detik | 0,46 detik | 0,54 detik; 0,28 saat Murka | 0,5 detik |
| Jurus | Wok Api | Sinar Bulan | Murka Kelam | Peri Penjaga |
| Jeda jurus | 6 detik | 6 detik | 14 detik | 14 detik |
| Ulti | Hujan Cabai | Bulan Jatuh | Belah Cakrawala | Sayap Fajar |

### Jurus

- **Wok Api:** lingkaran api, 38 damage dalam radius 4,6 meter.
- **Sinar Bulan:** laser sejauh 22 meter, 9 damage setiap 0,12 detik selama sekitar 1 detik. Arahnya mengikuti kamera.
- **Murka Kelam:** selama 8 detik serangan lebih cepat dan mengutuk musuh. Kutukan berlangsung 5 detik dan memberi 7 damage setiap 0,5 detik, atau 14 pada Naga Es, Ratu, dan Raja.
- **Peri Penjaga:** Pelita tetap di lapangan selama 6 detik dan menjaga karakter berikutnya. Setiap detik ia memulihkan 8 darah. Bila darah sudah penuh, ia memberi perisai 5, paling banyak 15, yang bertahan 10 detik.

### Ulti

Butuh energi 100, dipakai dari darat atau udara, dan punya jeda 12 detik. Setiap ulti punya cutscene pendek; pemain kebal selama cutscene dan sesaat setelahnya.

- **Hujan Cabai:** 12 cabai api, masing-masing 24 damage, ditutup satu ledakan 48 damage.
- **Bulan Jatuh:** bulan jatuh ke sasaran, 230 damage dalam radius 10 meter.
- **Belah Cakrawala:** tebasan sepanjang 120 meter, 260 damage dan kutukan 5 detik.
- **Sayap Fajar:** memulihkan 60 darah semua karakter yang masih berdiri dan membangunkan satu yang pingsan dengan 10 darah.

## 7. Aturan tempur

- **K1.** Energi terisi saat serangan mengenai musuh. Karakter aktif mendapat penuh, tiga lainnya setengah.
- **K2.** Setelah terkena serangan, pemain kebal 0,8 detik. Racun dan api tetap berjalan.
- **K3.** Bila karakter aktif pingsan, karakter berikutnya yang siap langsung maju.
- **K4.** Bila semua pingsan, tim kembali ke dapur dengan darah penuh. Bos yang sedang dilawan kembali ke awal. Bahan dan tahap cerita tidak hilang.
- **K5.** Api lebih kuat 1,6 kali pada slime biru dan 1,3 kali pada Naga Es.
- **K6.** Serangan mengarah otomatis ke musuh yang paling mungkin dimaksud, supaya bisa dimainkan di layar sentuh.

### Efek buruk

| Efek | Sumber | Akibat |
|---|---|---|
| Racun | Akar slime hijau | 3 damage per detik selama 4 detik |
| Terbakar | Semburan slime merah | 4 damage per detik selama 3 detik |
| Pusing | Batu slime coklat | Tidak bisa bergerak 0,2 detik |
| Beku | Napas dan Zaman Es naga | Tidak bisa bergerak; ganti karakter bila ada yang tidak beku |
| Lambat | Kristal naga | 5% per tumpukan, paling banyak 30%, hilang setelah 8 detik |
| Terpental keluar | Ekor naga | Karakter tidak bisa dipakai 6 detik |

Racun dan api tidak bisa membuat karakter cadangan pingsan.

## 8. Musuh

Slime dibedakan dengan warna **dan** hiasan kepala, sehingga jenisnya bisa dikenali tanpa bergantung pada warna.

| Slime | Hiasan | Jurus |
|---|---|---|
| Hijau | Dua daun | Akar beracun. Sekali saat darah di bawah 60%: masuk tanah, mengejar, lalu menerkam dengan 16 damage. |
| Biru | Satu pucuk | Lompat tinggi dan menghantam, 15 damage dan pemain terpental. Pecah menjadi tiga slime kecil saat darah tinggal 10%. |
| Merah | Tiga lidah api | Semburan api, 5 damage dan terbakar. Meledak 0,8 detik setelah kalah: 16 damage, radius 3,6 meter. |
| Coklat | Tiga batu | Lima lemparan batu, masing-masing 7 damage. Sekali saat darah di bawah 75%: perisai senilai setengah darahnya. |

| Ukuran | Darah | Catatan |
|---|---|---|
| Biasa | 70 | Tabrakan 9 damage |
| Besar | 220 | Hanya dipanggil Naga Es |
| Raja Slime | 650 | Tabrakan 20 damage, hantaman lompatan 24 damage, pecah menjadi tiga slime berdarah 65 |
| Pecahan kecil | 21, atau 40 dari slime besar | Tidak punya jurus |

Slime mengejar pemain yang mendekat dan yang menyerangnya. Mereka kembali ke tempat asal bila pemain menjauh.

## 9. Bos

### Aturan umum

- **B1.** Bos dan arenanya baru ada setelah cutscene pengantarnya.
- **B2.** Arena terkunci begitu pertarungan dimulai. Lari, lompat, melayang, jurus, dan ulti tidak bisa membawa pemain keluar.
- **B3.** Arena hanya terbuka bila bos kalah atau semua karakter pingsan.
- **B4.** Serangan memberi tanda di tanah atau di udara sebelum mengenai pemain.
- **B5.** Serangan yang harus dilompati menampilkan "LOMPAT!" 0,62 detik sebelum mengenai.
- **B6.** Mengalahkan bos memulihkan semua karakter dan memenuhi energi ulti.

### 9.1 Naga Es

Arena: lingkaran es di barat laut dengan batas 17 meter dari pusat dan pagar es. Darah 2.600.

| Serangan | Aba-aba | Akibat |
|---|---|---|
| Cakar | 0,75 detik | 16 damage, jarak 7,2 meter di depan |
| Napas es | 1,05 detik | 12 damage dan beku 3 detik, jarak 15 meter |
| Kepakan sayap | 0,95 detik | 10 damage dan terlempar, radius 11 meter |
| Sapuan ekor | 0,85 detik | 14 damage dan karakter terpental keluar 6 detik, radius 9 meter |
| Zaman Es | Naga terbang dan membuat bongkahan es raksasa | 45 damage dan beku 5 detik untuk semua karakter. Bisa dihindari dengan melompat. |

**Zaman Es** muncul saat darah turun melewati 66% dan 33%.

**Fase kedua, darah 50%:**

- Naga mendapat perisai es senilai 1.300, satu kali.
- Naga memanggil tiga slime acak, dengan peluang 40% salah satunya besar. Jeda minimum 20 detik.
- Naga menembakkan enam kristal yang mengejar dan memperlambat pemain. Jeda minimum 14 detik.
- Slime yang dipanggil menghilang saat naga kalah.

### 9.2 Ratu Catur dan Raja Catur

Arena: papan 8 x 8 di tenggara, setiap petak 4 meter, dengan dinding cahaya selama pertarungan.

Semua bidak bergerak menurut aturan catur. Petak yang akan dilewati menyala dulu. Bidak yang menabrak melempar pemain, dan pemain bisa memantul di antara bidak dan tepi papan.

| Bidak | Darah | Aba-aba | Damage |
|---|---|---|---|
| Ratu | 900 | 0,62 detik | 14 |
| Raja | 900 | 0,85 detik | 16 |
| Menteri | 150 | 0,65 detik | 9 |
| Benteng | 150 | 0,7 detik | 10 |
| Kuda | 150 | 0,7 detik | 10 |

| Fase | Pemicu | Isi |
|---|---|---|
| 1 | Pemain naik ke papan | Ratu memanggil menteri putih dan hitam. Ratu tidak bisa diserang sampai pelindungnya habis. |
| 2 | Darah Ratu 50% | Ratu murka, bergerak lebih cepat. Menteri, benteng, dan kuda hitam maju. Ratu kembali terlindungi. |
| 3 | Darah Ratu 10% | Ratu menangis dan Raja melompat ke papan. Pemain yang masih di tanah saat Raja mendarat: karakter aktif tersisa paling banyak 10 darah, yang lain paling banyak 50. Bisa dihindari dengan melompat. |
| 4 | Setelah Raja mendarat | Ratu pulih. Menteri, benteng, dan kuda dari kedua warna ikut bermain, tetapi hanya Ratu dan Raja yang bisa diserang. |

**Aturan khusus**

- Satu serangan melempar pemain paling banyak 3 kali, atau 6 kali setelah Raja datang.
- Pukulan sebesar apa pun tidak bisa melewati batas 50% dan 10%; setiap fase pasti terjadi.
- Bidak memperkirakan arah lari pemain dan bekerja sama: satu menyerang, yang lain menutup jalan keluar atau menunggu di tempat pemain jatuh.
- Saat Ratu atau Raja tumbang, satu menteri, satu benteng, dan satu kuda ikut hilang.
- Yang tersisa menghidupkan pasangannya dalam 6 detik. Bila ia dikalahkan sebelum itu, pertarungan selesai.
- Kebangkitan hanya sekali, dan darah yang tersisa dibagi dua di antara keduanya.

## 10. Antarmuka, suara, dan aksesibilitas

### Layar

| Layar | Isi |
|---|---|
| Menu | Judul, cerita singkat, daftar tombol, kualitas grafis, "Mulai main", suara |
| Main | Peta kecil, tujuan, daftar bahan (tahap 0), penunjuk arah dengan jarak, kartu empat karakter, darah, tenaga, jurus dan ulti, darah bos |
| Cutscene | Pita hitam atas dan bawah, dialog, kartu resep, "Lewati" |
| Jeda | Isi menu ditambah "Lanjut" dan "Ulangi dari awal" |
| Akhir | "Nasi goreng siap", lama bermain, kabar mie ayam, "Main lagi" |
| Gagal | Pesan bila game tidak bisa dimuat atau grafis terputus |

### Kebutuhan antarmuka

- **A1.** Tujuan yang aktif selalu terlihat saat bermain.
- **A2.** Game berhenti sendiri saat tab disembunyikan atau kunci mouse dilepas.
- **A3.** Di HP, game tampil mendatar walaupun HP dipegang tegak, dan mencoba layar penuh. Bila layar penuh ditolak, game tetap jalan.
- **A4.** Kontrol sentuh tidak saling menimpa pada layar sekecil 568 x 320.
- **A5.** Kontrol menghindari poni dan sudut layar.

### Suara

Semua efek suara dibuat langsung oleh browser (Web Audio), tanpa berkas audio. Pemain bisa mematikannya dari menu.

### Aksesibilitas

- Dialog cutscene dibacakan pembaca layar.
- Guncangan, putaran, dan animasi spanduk dikurangi bila perangkat meminta gerak dikurangi.
- Jenis slime tidak dibedakan dengan warna saja.
- Permainan 3D-nya sendiri belum bisa dimainkan dengan pembaca layar.

## 11. Kebutuhan teknis

### Teknologi

| Bagian | Pilihan |
|---|---|
| Halaman | Next.js 16, React 19, Tailwind CSS 4, TypeScript |
| 3D | three.js 0.188 dengan WebGL 2 |
| Model | Dibuat dengan skrip Blender, dikompres dengan meshopt |
| Hosting | Vercel; push ke `main` langsung tayang |
| Server | Tidak ada. Semua halaman statis. |

### Peta kode (`frontend/src/features/game`)

| Berkas | Tanggung jawab |
|---|---|
| `GameClient.tsx` | Menu, HUD, kontrol sentuh, dialog |
| `engine.ts` | Putaran game, pemain, tempur, tahap cerita, kamera |
| `story.ts` | Empat cutscene dan dialognya |
| `world.ts` | Bentuk pulau, laut, tanaman, pulau bos |
| `slimes.ts` | Jurus slime |
| `dragon.ts`, `chess.ts` | Dua bos |
| `hero.ts` | Animasi karakter |
| `ultimate.ts`, `moon.ts`, `dark.ts`, `light.ts` | Efek jurus dan ulti tiap karakter |
| `graphics.ts`, `lod.ts`, `occlusion.ts`, `fuse.ts` | Kualitas grafis dan penghematan gambar |
| `landscape.ts`, `profile.ts` | Orientasi HP, alat ukur performa |

### Kualitas grafis

| Tingkat | Piksel per frame, maks. | Bayangan | Rumput |
|---|---|---|---|
| Super rendah | 0,45 juta | Tidak ada, hanya bercak di bawah karakter | 12% |
| Rendah | 0,8 juta | 1024 | 35% |
| Menengah | 2,1 juta | 2048 | 70% |
| Tinggi | 5 juta | 2048 | 100% |

- Tanpa pilihan pemain, game menebak tingkat dari perangkat, lalu turun satu tingkat bila fps rendah selama dua pengukuran 3 detik berturut-turut (di bawah 42 fps; di bawah 30 fps untuk turun ke Super rendah).
- Pilihan pemain disimpan di perangkat dan tidak diubah otomatis.

### Pemuatan

- Total tujuh model: sekitar 1,5 MB.
- Yang wajib sebelum mulai hanya Koki dan benda dunia. Tiga karakter lain diunduh saat menu terbuka.
- Naga diunduh saat empat bahan terkumpul, bidak catur saat tahap melawan naga.
- Benda di luar pandangan atau tertutup bukit tidak digambar.

### Privasi

Game tidak meminta data pribadi dan tidak memakai pelacak. Satu-satunya data yang disimpan adalah pilihan kualitas grafis, di perangkat pemain.

### Alat ukur

Tambahkan `?profil` pada alamat untuk melihat fps, waktu CPU dan GPU, draw call, segitiga, dan memori.

## 12. Kriteria penerimaan dan pengujian

| Kode | Kriteria | Hasil terakhir |
|---|---|---|
| P1 | Game bisa diselesaikan dari cutscene 1 sampai layar akhir | Lolos |
| P2 | Sebelum gilirannya, kedua arena berada di bawah laut dan tidak punya benda padat | Lolos |
| P3 | Cutscene bisa dijeda dan dilewati tanpa merusak tahap berikutnya | Lolos di keempat cutscene |
| P4 | Keempat karakter tidak bisa keluar dari kedua arena | Lolos |
| P5 | Semua pingsan: kembali ke dapur, bos ulang, arena terbuka | Lolos |
| P6 | Melompat dalam 0,45 detik setelah "LOMPAT!" menghindari Zaman Es | Lolos |
| P7 | Semua langkah bidak sesuai aturan catur | Lolos |
| P8 | Satu serangan melempar paling banyak 3 kali, 6 kali setelah Raja datang | Lolos |
| P9 | "Ulangi dari awal" menghasilkan permainan baru | Lolos |
| P10 | Kontrol sentuh tidak bertumpuk di 375 x 667, 844 x 390, dan 568 x 320 | Lolos di simulasi |
| P11 | Cutscene berjalan 60 fps | Median 60 fps di satu laptop, tingkat Rendah. Ada sendatan sesaat sampai sekitar 0,1 detik. |
| P12 | Lint, pemeriksaan tipe, dan build produksi bersih | Lolos |

**Belum diuji:** HP asli, Safari, Firefox, dan pemain yang belum pernah melihat game ini.

**Catatan:** tes otomatisnya (Playwright) dijalankan dari luar repo dan belum ikut disimpan. Lihat bagian 14.

### Pemeriksaan sebelum rilis

1. `pnpm lint && pnpm typecheck && pnpm build`
2. Main dari awal sampai tamat sekali di laptop.
3. Main sampai bahan pertama di HP.
4. Setelah tayang, buka situsnya dan mulai permainan.

## 13. Metrik keberhasilan

Semua target di bawah adalah **[Usulan]**. Saat ini game tidak mengukur apa pun, jadi angka awalnya belum diketahui.

| Metrik | Target usulan | Alasan |
|---|---|---|
| Pemain yang menekan "Mulai main" lalu mengambil satu bahan | 60% | Mengukur T1 |
| Pemain yang sampai Naga Es | 35% | Mengukur panjang tahap 0 |
| Pemain yang tamat | 15% | Mengukur T2 dan tingkat kesulitan |
| Percobaan rata-rata sebelum mengalahkan setiap bos | 2 sampai 4 | Menantang, tidak buntu |
| Sesi dengan median minimal 30 fps di HP | 90% | Mengukur T5 |

Pengukuran butuh analitik. Bila ditambahkan, gunakan yang tanpa cookie dan tanpa data pribadi, lalu perbarui bagian Privasi.

## 14. Rencana berikutnya

Semua isi bagian ini adalah **[Usulan]**, diurutkan menurut prioritas.

### Prioritas 1: memperkuat bab 1

| Pekerjaan | Alasan | Selesai jika |
|---|---|---|
| Uji di HP asli dan Safari | Baru diuji di simulasi dan Chrome | Bisa tamat di satu Android dan satu iPhone |
| Simpan progres | Menutup tab menghapus semuanya | Bahan, tahap, dan waktu pulih setelah halaman dimuat ulang |
| Simpan tes otomatis di repo | Tes bisa hilang dan tidak jalan sebelum rilis | Satu perintah menjalankan semua tes |
| Coba dengan 5 pemain baru | Tingkat kesulitan belum diuji ke orang lain | Catatan tempat mereka bingung atau berhenti |

### Prioritas 2: bab 2, mie ayam

- Bahan: mie, ayam, sawi, daun bawang, kecap.
- Memakai pola yang sama: resep, jelajah, masak, gangguan, bos.
- Perlu diputuskan: pulau baru atau pulau yang sama, musuh baru, bos baru, dan apakah kecap dari bab 1 terbawa.
- Selesai jika pemain bisa lanjut dari cutscene 4 ke bab 2 dan tulisan "Segera hadir" dihapus.

### Prioritas 3: pelengkap

- Musik latar untuk jelajah, tiap bos, dan cutscene.
- Pilihan tingkat kesulitan.
- Dukungan gamepad dan pengaturan ulang tombol.
- Video perkenalan yang memuat cerita dan kedua bos.

## 15. Risiko dan keputusan terbuka

### Risiko

| Risiko | Dampak | Penanganan |
|---|---|---|
| Performa di HP lama | Pemain berhenti di awal | Tingkat grafis otomatis; uji di HP asli |
| Arena terkunci terasa menjebak | Pemain menyerah | Kalah tidak menghapus progres; pantau jumlah percobaan |
| Semua pingsan mengulang bos dari awal | Bos terasa terlalu panjang | Pertimbangkan titik ulang di pertengahan fase |
| Push ke `main` langsung tayang | Kesalahan langsung terlihat pemain | Ikuti pemeriksaan sebelum rilis di bagian 12 |
| `engine.ts` lebih dari 2.300 baris | Perubahan makin lambat dan rawan | Pisahkan tempur dan kamera sebelum bab 2 |

### Keputusan yang masih terbuka

1. Apakah semua pingsan tetap menjadi jalan keluar dari arena? Sekarang ya, supaya pemain tidak terjebak.
2. Apakah progres disimpan di perangkat saja, atau perlu akun?
3. Apakah bab 2 memakai pulau yang sama?
4. Siapa sasaran pemain utama: umum, atau komunitas tertentu?
5. Apakah game akan tetap gratis tanpa iklan?

### Istilah

| Istilah | Arti |
|---|---|
| Aba-aba | Waktu tanda sebelum serangan mengenai |
| Damage | Jumlah darah yang berkurang |
| Jurus, ulti | Kemampuan khusus dengan tombol E dan Q |
| Tahap | Posisi pemain dalam cerita, 0 sampai 3 |
| HUD | Informasi di layar saat bermain |
