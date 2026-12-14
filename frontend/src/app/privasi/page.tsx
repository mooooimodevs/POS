import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privasi · Takar" };

export default function PrivasiPage() {
  return (
    <div className="landing-v3 min-h-dvh px-4 py-20">
      <main className="mx-auto max-w-[680px]">
        <Link href="/" className="lv-link text-[15px]">Kembali ke beranda</Link>
        <h1 className="lv-h2 mt-6 text-fg">Privasi</h1>
        <p className="lv-label mt-2 text-fg-muted">Diperbarui 14 Desember 2026</p>
        <div className="mt-8 flex flex-col gap-5 text-[16px] leading-[26px] text-fg-muted">
          <p><span className="text-fg">Akun.</span> Manajer membuat akun untuk staf. Yang disimpan: email, nama, peran, dan kata sandi dalam bentuk hash. Tidak ada pendaftaran mandiri.</p>
          <p><span className="text-fg">Data usaha.</span> Daftar bahan, stok, permintaan pembelian, supplier, harga beli, dan resep disimpan di database Supabase (server Tokyo). Setiap perubahan dicatat bersama akun yang melakukannya.</p>
          <p><span className="text-fg">Siapa yang bisa melihat.</span> Hanya akun yang dibuat manajer. Harga dan resep dibatasi per peran di database, tidak hanya di tampilan.</p>
          <p><span className="text-fg">Akun demo.</span> Akun demo dipakai bersama oleh siapa saja yang mencoba. Jangan memasukkan data usaha sungguhan ke akun demo.</p>
          <p><span className="text-fg">Cookie.</span> Satu cookie sesi untuk menjaga kamu tetap masuk. Tidak ada cookie pelacak atau analitik.</p>
        </div>
      </main>
    </div>
  );
}
