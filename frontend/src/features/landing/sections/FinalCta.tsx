import { Reveal } from "../components/Reveal";
import Link from "next/link";
import { ArrowLabel } from "../components/ArrowLabel";

export function FinalCta() {
  return (
    <section id="mulai" aria-labelledby="cta-title" className="border-t border-line bg-void-2 py-28 sm:py-36">
      <div className="mx-auto max-w-[1240px] px-4 text-center sm:px-6">
        <Reveal><h2 id="cta-title" className="lv-h2 mx-auto max-w-[680px] text-fg">Lihat sendiri dari tiga sisi.</h2>
        <p className="lv-lead mx-auto mt-5 max-w-[520px] text-fg-muted">Masuk sebagai gudang, purchasing, atau manajer dengan akun demo, lalu jalankan satu permintaan pembelian dari awal sampai barang diterima.</p></Reveal>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/masuk#akun-demo" className="lv-btn lv-btn-primary lv-btn-arrow"><ArrowLabel>Coba akun demo</ArrowLabel></Link>
          <a href="#kalkulator" className="lv-btn lv-btn-ghost">Hitung biaya bahan</a>
        </div>
      </div>
    </section>
  );
}
