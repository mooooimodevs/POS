import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privasi · Tambal" };

export default function PrivasiPage() {
  return (
    <div className="landing-v3 min-h-dvh px-4 py-20">
      <main className="mx-auto max-w-[680px]">
        <Link href="/" className="lv-link text-[15px]">Kembali ke beranda</Link>
        <h1 className="lv-h2 mt-6 text-fg">Privasi</h1>
        <p className="lv-label mt-2 text-fg-muted">Berlaku untuk prototipe GTNIC 2026, 18 November 2026</p>
        <div className="mt-8 flex flex-col gap-5 text-[16px] leading-[26px] text-fg-muted">
          <p>Tambal versi ini adalah prototipe lomba. Belum ada akun, unggahan data, atau pembayaran.</p>
          <p><span className="text-fg">Mode Demo</span> memakai data karangan untuk satu warung contoh. Tidak ada data milikmu di sana.</p>
          <p><span className="text-fg">Kalkulator estimasi</span> mengirim angka yang kamu isi ke server hanya untuk dihitung, lalu hasilnya dikirim balik. Angka itu tidak disimpan.</p>
          <p><span className="text-fg">Video demo lengkap</span> di YouTube baru dimuat setelah kamu menekan putar, lewat youtube-nocookie.com.</p>
          <p>Landing menyimpan satu setelan di browsermu: apakah gerak latar sedang dijeda. Tidak ada cookie pelacak atau analitik.</p>
        </div>
      </main>
    </div>
  );
}
