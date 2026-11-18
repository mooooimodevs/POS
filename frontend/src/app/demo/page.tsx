import { LeakMap } from "@/demo/ui/LeakMap";
import { PageHead } from "@/demo/PageHead";

export default function RingkasanPage() {
  return (
    <>
      <PageHead title="Peta Kebocoran" question="Ke mana untung bulan ini bocor, dan mana yang paling besar? Pilih kotak untuk melihat cara menambalnya." />
      <LeakMap />
    </>
  );
}
