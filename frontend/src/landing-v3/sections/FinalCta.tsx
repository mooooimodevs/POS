import Link from "next/link";
import { TerrainShader } from "../shaders/TerrainShader";

export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="relative isolate overflow-hidden py-28 sm:py-36">
      <TerrainShader id="terrain-echo" variant="echo" className="absolute inset-0 -z-20" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,var(--color-void)_0%,color-mix(in_oklab,var(--color-void)_70%,transparent)_50%,var(--color-void)_100%)]" />
      <div className="mx-auto max-w-[1240px] px-4 text-center sm:px-6">
        <h2 id="cta-title" className="lv-h2 mx-auto max-w-[620px] text-fg">Cari bocornya dulu. Tambalnya bisa minggu ini.</h2>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/demo" className="lv-btn lv-btn-primary">Coba Mode Demo</Link>
          <a href="#kalkulator" className="lv-btn lv-btn-ghost">Hitung perkiraan bocor</a>
        </div>
      </div>
    </section>
  );
}
