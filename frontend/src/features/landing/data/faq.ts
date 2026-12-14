export type Faq = { q: string; a: string };

export const FAQ: Faq[] = [
  {
    q: "Apakah staf gudang bisa melihat harga beli?",
    a: "Tidak. Harga beli, nilai stok, dan supplier hanya terlihat oleh purchasing dan manajer. Resep dan HPP hanya untuk manajer. Batasan ini dipasang di database, jadi data harga tidak pernah dikirim ke akun gudang.",
  },
  {
    q: "Bagaimana kalau barang datang tidak lengkap?",
    a: "Gudang mencatat jumlah yang benar-benar diterima. Sisanya tetap tercatat dalam pengiriman sampai datang, atau ditutup oleh purchasing kalau supplier membatalkan.",
  },
  {
    q: "Bisakah stok diubah langsung?",
    a: "Tidak. Stok hanya berubah lewat barang masuk, barang keluar, atau stok opname. Setiap perubahan menyimpan siapa yang mencatat, kapan, dan alasannya.",
  },
  {
    q: "Apakah terhubung dengan aplikasi kasir?",
    a: "Belum. Pemakaian bahan dicatat sebagai barang keluar oleh gudang, dan selisih dengan stok fisik dibereskan lewat stok opname.",
  },
  {
    q: "Bisa dipakai di HP?",
    a: "Bisa. Halaman stok dan permintaan dirancang untuk layar HP, karena di situlah gudang bekerja. Manajer dan purchasing bisa memakai HP atau laptop.",
  },
  {
    q: "Bagaimana cara mencobanya?",
    a: "Masuk dengan akun demo dari halaman Masuk. Ada tiga akun, satu untuk tiap peran, supaya bisa dibandingkan apa yang dilihat gudang, purchasing, dan manajer.",
  },
];
