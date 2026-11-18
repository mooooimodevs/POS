import { SpotlightCard } from "../components/SpotlightCard";
import { LeakMap } from "@/demo/ui/LeakMap";
import { ShiftRadar } from "@/demo/ui/ShiftRadar";
import { ChannelProfit } from "@/demo/ui/ChannelProfit";
import { PromoCheck } from "@/demo/ui/PromoCheck";
import { WasteBoard } from "@/demo/ui/WasteBoard";

/*
  Bento sizes follow weight: Peta Kebocoran is the screen every owner opens
  first, so it gets the big cell. The other four answer one question each.
*/
const CARDS = [
  {
    id: "peta",
    title: "Peta Kebocoran",
    line: "Semua bocor bulan ini dalam satu layar, yang paling besar paling lebar. Kamu tahu harus mulai dari mana.",
    ui: <LeakMap interactive={false} compact />,
    span: "lg:col-span-4 lg:row-span-2",
  },
  {
    id: "radar",
    title: "Radar Shift",
    line: "Kelihatan shift mana yang kasnya sering kurang, tanpa menuduh siapa-siapa.",
    ui: <ShiftRadar compact />,
    span: "lg:col-span-2",
  },
  {
    id: "untung",
    title: "Untung Riil per Channel",
    line: "Ramai di aplikasi belum tentu untung. Ini sisa uangnya setelah komisi.",
    ui: <ChannelProfit compact />,
    span: "lg:col-span-2",
  },
  {
    id: "promo",
    title: "Cek Promo",
    line: "Tahu promo mana yang bikin ramai tapi bikin rugi.",
    ui: <PromoCheck compact />,
    span: "lg:col-span-3",
  },
  {
    id: "basi",
    title: "Papan Basi + Saran Produksi",
    line: "Bahan yang harus habis hari ini, dan berapa porsi yang perlu dimasak besok.",
    ui: <WasteBoard compact />,
    span: "lg:col-span-3",
  },
];

export function Features() {
  return (
    <section id="fitur" aria-labelledby="fitur-title" className="scroll-mt-20 pb-24 sm:pb-32">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr] lg:items-end">
          <h2 id="fitur-title" className="lv-h2 max-w-[560px] text-fg">Lima layar, masing-masing menjawab satu pertanyaan.</h2>
          <p className="lv-lead max-w-[460px] text-fg-muted lg:justify-self-end">
            Potongan di bawah adalah komponen dashboard yang sama dengan Mode Demo, memakai data satu warung contoh.
          </p>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-6">
          {CARDS.map((c) => (
            <SpotlightCard key={c.id} className={`flex flex-col p-5 sm:p-6 ${c.span}`}>
              <h3 className="lv-h3 text-fg">{c.title}</h3>
              <p className="mt-1.5 max-w-[520px] text-[15px] leading-6 text-fg-muted">{c.line}</p>
              <div className="mt-6 min-w-0 flex-1 overflow-hidden" aria-label={`Contoh tampilan ${c.title}, data contoh`} role="img">
                <div aria-hidden="true" className="h-full">{c.ui}</div>
              </div>
            </SpotlightCard>
          ))}
        </div>
        <p className="lv-label mt-4 text-fg-muted">Semua angka di kartu: data contoh Mode Demo.</p>
      </div>
    </section>
  );
}
