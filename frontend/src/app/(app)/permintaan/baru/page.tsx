import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { requireRole } from "@/lib/auth";
import { getPositions, stockFlag, suggestion } from "@/lib/data";
import { num } from "@/lib/format";
import { RequestForm, type ItemOption } from "./RequestForm";

export const metadata: Metadata = { title: "Buat permintaan" };

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ saran?: string; item?: string }> }) {
  const { supabase } = await requireRole("gudang", "manajer");
  const { saran, item } = await searchParams;
  const [positions, convRes] = await Promise.all([
    getPositions(supabase),
    supabase.from("unit_conversions").select("item_id, satuan, faktor").order("faktor"),
  ]);

  const options: ItemOption[] = positions.map((p) => ({
    id: p.item_id,
    nama: p.nama,
    satuan_dasar: p.satuan_dasar,
    units: [
      { satuan: p.satuan_dasar, faktor: 1 },
      ...(convRes.data ?? []).filter((c) => c.item_id === p.item_id).map((c) => ({ satuan: c.satuan as string, faktor: num(c.faktor) })),
    ],
    di_gudang: p.di_gudang,
    proyeksi: p.di_gudang + p.dalam_proses + p.dalam_pengiriman,
    minimum: p.stok_minimum,
    saran: suggestion(p),
  }));

  // Prefill: every item below minimum (from /stok), or one item from its detail page.
  const initial = saran
    ? positions.filter((p) => stockFlag(p) === "perlu").map((p) => p.item_id)
    : item ? [item] : [];

  return (
    <>
      <p className="mb-2 text-[14px]"><Link href="/permintaan" className="lv-link">← Permintaan</Link></p>
      <PageHeader title="Buat permintaan pembelian"
        lead="Saran jumlah = stok minimum dikurangi proyeksi (di gudang + dalam proses + dalam pengiriman). Ubah bila perlu." />
      <RequestForm items={options} initial={initial} />
    </>
  );
}
