/*
  Testimoni Orbit.
  Belum ada wawancara UMKM, jadi semua entri adalah placeholder berlabel.
  Jangan isi nama, usaha, atau kutipan karangan (antislop R-18). Ganti satu
  per satu dengan kutipan asli hasil wawancara (dengan izin tertulis), lalu set
  isPlaceholder: false. Avatar selalu inisial, tidak pakai foto.
*/

export type Testimonial = {
  id: string;
  /** <= 30 kata */
  quote: string;
  name: string;
  business: string;
  city: string;
  /** Satu metrik hasil, mis. "Selisih kas turun Rp600 rb/bulan" */
  metric: string;
  isPlaceholder: boolean;
};

const slot = (n: number): Testimonial => ({
  id: `slot-${n}`,
  quote: "[Kutipan wawancara UMKM, maksimal 30 kata, dengan izin narasumber]",
  name: "[Nama]",
  business: "[Jenis usaha]",
  city: "[Kota]",
  metric: "[Metrik hasil setelah memakai Tambal]",
  isPlaceholder: true,
});

export const TESTIMONIALS: Testimonial[] = [1, 2, 3, 4, 5, 6].map(slot);

export const PLACEHOLDER_LABEL = "Contoh, akan diganti hasil wawancara";

export function initials(name: string): string {
  if (name.startsWith("[")) return "··";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
