import type { Metadata } from "next";
import { ShiftRadar } from "@/features/demo/ui/ShiftRadar";
import { PageHead } from "@/features/demo/PageHead";

export const metadata: Metadata = { title: "Radar Shift · Mode Demo Takar" };

export default function Page() {
  return (
    <>
      <PageHead title="Radar Shift" question="Di shift dan hari apa kas paling sering kurang?" />
      <div className="rounded-[16px] bg-void-2 p-4 shadow-[inset_0_0_0_1px_var(--color-line)] sm:p-6"><ShiftRadar /></div>
    </>
  );
}
