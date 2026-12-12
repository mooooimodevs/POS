/*
  Advantages against the tools an owner already uses, compared by category
  (cashier app, spreadsheet, delivery-app report), never by brand: a brand
  comparison would need checked facts about each product. Every "Arus" cell
  describes something the Mode Demo already shows.
*/

type Cell = { yes: boolean; text: string };
type Row = { id: string; what: string; arus: string; others: [Cell, Cell, Cell] };

const TOOLS = ["Aplikasi kasir", "Spreadsheet manual", "Laporan aplikasi pesan-antar"] as const;

const ROWS: Row[] = [
  {
    id: "gabung",
    what: "Data kasir, QRIS, dan pesan-antar dihitung bersama",
    arus: "Ya. Semua sumber masuk ke satu perhitungan per bulan.",
    others: [
      { yes: false, text: "Hanya transaksi yang lewat kasir itu." },
      { yes: true, text: "Bisa, kalau datanya disalin dan dicocokkan sendiri." },
      { yes: false, text: "Hanya pesanan dari aplikasi itu." },
    ],
  },
  {
    id: "untung",
    what: "Untung bersih per channel, setelah bahan baku dan komisi",
    arus: "Ya. Layar Untung Riil memotong HPP dan komisi tiap channel.",
    others: [
      { yes: false, text: "Umumnya omzet per metode bayar, tanpa komisi aplikasi." },
      { yes: true, text: "Bisa, dengan rumus yang dibuat dan dirawat sendiri." },
      { yes: false, text: "Komisi terlihat, tapi biaya bahan tidak." },
    ],
  },
  {
    id: "kas",
    what: "Pola selisih kas per shift dan hari",
    arus: "Ya. Radar Shift menandai shift yang sering kurang.",
    others: [
      { yes: false, text: "Sebagian punya laporan tutup kas, tanpa pola mingguan." },
      { yes: false, text: "Harus direkap manual tiap hari." },
      { yes: false, text: "Tidak mencatat kas di toko." },
    ],
  },
  {
    id: "promo",
    what: "Promo dinilai dari untung, bukan dari ramainya",
    arus: "Ya. Cek Promo membandingkan untung sebelum dan saat promo.",
    others: [
      { yes: false, text: "Menampilkan jumlah terjual saat promo." },
      { yes: true, text: "Bisa, kalau data sebelum promo masih disimpan." },
      { yes: false, text: "Menampilkan pesanan promo, tanpa biaya bahan." },
    ],
  },
  {
    id: "langkah",
    what: "Tiap temuan datang dengan langkah perbaikan dan perkiraan rupiah",
    arus: "Ya. Peta Kebocoran mengurutkan bocor dan memberi satu langkah untuk tiap bocor.",
    others: [
      { yes: false, text: "Hanya laporan angka." },
      { yes: false, text: "Kesimpulannya ditarik sendiri." },
      { yes: false, text: "Hanya laporan angka." },
    ],
  },
];

function Mark({ yes }: { yes: boolean }) {
  return (
    <span aria-hidden="true" className={`mt-[3px] grid h-4 w-4 shrink-0 place-items-center rounded-[3px] ${yes ? "bg-void-3 text-fg" : "text-fg-muted shadow-[inset_0_0_0_1px_var(--color-line-strong)]"}`}>
      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="square">
        {yes ? <path d="M3.5 8.5 6.5 11.5 12.5 4.5" /> : <path d="M4.5 8h7" />}
      </svg>
    </span>
  );
}

function Other({ c }: { c: Cell }) {
  return (
    <span className="flex gap-2 text-[14px] leading-[21px] text-fg-muted">
      <Mark yes={c.yes} />
      <span>
        <span className="sr-only">{c.yes ? "Bisa, dengan catatan: " : "Tidak: "}</span>
        {c.text}
      </span>
    </span>
  );
}

export function Features() {
  return (
    <section id="fitur" aria-labelledby="fitur-title" className="scroll-mt-20 border-t border-line py-24 sm:py-32">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="max-w-[720px]">
          <h2 id="fitur-title" className="lv-h2 text-fg">Apa bedanya dengan alat yang sudah kamu pakai.</h2>
          <p className="lv-lead mt-5 text-fg-muted">
            Aplikasi kasir mencatat penjualan. Spreadsheet bisa menghitung apa saja, asal kamu yang menyusun. Arus menggabungkan semua data itu, lalu langsung menunjukkan di mana untung hilang.
          </p>
        </div>

        {/* Desktop: one comparison table. */}
        <div className="mt-12 hidden overflow-hidden rounded-[var(--radius-card)] shadow-[inset_0_0_0_1px_var(--color-line)] lg:block">
          <table className="w-full table-fixed border-collapse text-left">
            <caption className="sr-only">Perbandingan Arus dengan aplikasi kasir, spreadsheet manual, dan laporan aplikasi pesan-antar</caption>
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[24%]" />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="p-4 text-[14px] font-normal text-fg-muted">Yang kamu butuhkan</th>
                <th scope="col" className="bg-[color-mix(in_oklab,var(--color-primary)_7%,var(--color-void))] p-4">
                  <span className="text-[15px] font-semibold text-fg">Arus</span>
                </th>
                {TOOLS.map((t) => (
                  <th key={t} scope="col" className="p-4 text-[14px] font-medium text-fg">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.id} className="border-b border-line align-top last:border-0">
                  <th scope="row" className="p-4 text-[15px] leading-[22px] font-medium text-fg">{r.what}</th>
                  <td className="bg-[color-mix(in_oklab,var(--color-primary)_7%,var(--color-void))] p-4 text-[14px] leading-[21px] text-fg">{r.arus}</td>
                  {r.others.map((c, i) => (
                    <td key={i} className="p-4"><Other c={c} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Phone and tablet: one block per need, Arus first. */}
        <ol className="mt-10 space-y-4 lg:hidden">
          {ROWS.map((r) => (
            <li key={r.id} className="rounded-[var(--radius-card)] p-5 shadow-[inset_0_0_0_1px_var(--color-line)]">
              <h3 className="text-[16px] leading-6 font-medium text-fg">{r.what}</h3>
              <p className="mt-3 rounded-[8px] bg-[color-mix(in_oklab,var(--color-primary)_7%,var(--color-void))] p-3 text-[14px] leading-[21px] text-fg">
                <span className="font-semibold">Arus: </span>
                {r.arus}
              </p>
              <dl className="mt-3 space-y-2.5">
                {r.others.map((c, i) => (
                  <div key={i}>
                    <dt className="text-[13px] leading-[18px] font-medium text-fg">{TOOLS[i]}</dt>
                    <dd className="mt-0.5"><Other c={c} /></dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>

        <p className="mt-5 max-w-[720px] text-[13px] leading-5 text-fg-muted">
          Perbandingan per jenis alat, bukan per merek. Fitur tiap aplikasi kasir berbeda-beda, jadi cek juga aplikasi yang kamu pakai. Kolom Arus menggambarkan yang sudah bisa dicoba di Mode Demo.
        </p>
      </div>
    </section>
  );
}
