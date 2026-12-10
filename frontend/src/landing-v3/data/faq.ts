export type Faq = { q: string; a: string };

export const FAQ: Faq[] = [
  {
    q: "Data usahaku aman?",
    a: "Ini prototipe untuk lomba. Mode Demo memakai data contoh, dan kalkulator hanya menghitung angka yang kamu isi tanpa menyimpannya. Belum ada unggahan data sungguhan, jadi belum ada data usahamu yang kami simpan.",
  },
  {
    q: "Harus ganti aplikasi kasir?",
    a: "Tidak. Arus dirancang untuk membaca data yang sudah kamu punya: export CSV kasir, Excel, mutasi QRIS, dan laporan aplikasi pesan-antar. Pembacaan foto nota menyusul. Kasirnya tetap yang lama. Di prototipe ini unggahan file belum aktif.",
  },
  {
    q: "Apakah karyawan jadi dicurigai?",
    a: "Radar Shift menunjukkan pola, bukan pelaku. Selisih kas sering datang dari kembalian, salah catat, atau uang keluar yang lupa ditulis. Pakai sebagai bahan ngobrol dengan tim, bukan sebagai bukti.",
  },
  {
    q: "Apakah Arus memakai AI?",
    a: "Belum. Angka di Mode Demo dihitung dengan rumus biasa yang bisa kamu cek sendiri: rata-rata, selisih, dan persentase. Pembacaan foto nota otomatis masih rencana.",
  },
  {
    q: "Bisa dibuka di HP?",
    a: "Bisa. Landing dan Mode Demo disusun mulai dari layar 360 px, jadi Peta Kebocoran dan layar lain di Mode Demo tetap terbaca di HP.",
  },
  {
    q: "Cara mulainya bagaimana?",
    a: "Buka Mode Demo untuk melihat dashboard dengan data satu warung contoh, atau isi kalkulator di atas untuk perkiraan kasar bocor usahamu sendiri.",
  },
];
