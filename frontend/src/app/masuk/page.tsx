import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Masuk · Tambal" };

export default function MasukPage() {
  return (
    <div className="landing-v3 grid min-h-dvh place-items-center px-4">
      <main className="max-w-[440px] text-center">
        <h1 className="lv-h2 text-fg">Akun belum dibuka</h1>
        <p className="lv-lead mt-4 text-fg-muted">Tambal masih prototipe, jadi belum ada login dan unggah data sungguhan. Semua fitur bisa dicoba di Mode Demo dengan data contoh.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/demo" className="lv-btn lv-btn-primary">Coba Mode Demo</Link>
          <Link href="/" className="lv-btn lv-btn-ghost">Kembali ke beranda</Link>
        </div>
      </main>
    </div>
  );
}
