import Link from "next/link";
import { ArrowLabel } from "../components/ArrowLabel";

export function FinalCta() {
  return (
    <section id="mulai" aria-labelledby="cta-title" className="border-t border-line bg-void-2 py-28 sm:py-36">
      <div className="mx-auto max-w-[1240px] px-4 text-center sm:px-6">
        <h2 id="cta-title" className="lv-h2 mx-auto max-w-[680px] text-fg">Cari tahu dulu di mana untungmu bocor.</h2>
        <p className="lv-lead mx-auto mt-5 max-w-[520px] text-fg-muted">Buka Mode Demo tanpa daftar, atau isi empat angka di kalkulator untuk perkiraan kasar usahamu sendiri.</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/demo" className="lv-btn lv-btn-primary lv-btn-arrow"><ArrowLabel>Coba Sekarang</ArrowLabel></Link>
          <a href="#kalkulator" className="lv-btn lv-btn-ghost">Hitung perkiraan bocor</a>
        </div>
      </div>
    </section>
  );
}
