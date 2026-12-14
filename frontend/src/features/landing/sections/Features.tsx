import { Reveal } from "../components/Reveal";
/*
  Compared by category (WhatsApp group, spreadsheet, cashier app), never by
  brand. Every "Takar" cell describes something Takar already does.
*/

type Cell = { yes: boolean; text: string };
type Row = { id: string; what: string; arus: string; others: [Cell, Cell, Cell] };

const TOOLS = ["Grup WhatsApp dan buku catatan", "Spreadsheet bersama", "Aplikasi kasir"] as const;

const ROWS: Row[] = [
  {
    id: "posisi",
    what: "Stok di gudang, dalam proses, dan dalam pengiriman terlihat bersama",
    arus: "Ya. Satu tabel stok menampilkan ketiganya plus proyeksinya.",
    others: [
      { yes: false, text: "Harus ditanyakan ke orang yang memegang catatan." },
      { yes: true, text: "Bisa, kalau semua orang rajin memperbarui baris yang sama." },
      { yes: false, text: "Umumnya hanya stok yang sudah ada di toko." },
    ],
  },
  {
    id: "alur",
    what: "Status setiap permintaan pembelian, dari diajukan sampai diterima",
    arus: "Ya. Lima status dengan nama orang yang memegang tiap langkah.",
    others: [
      { yes: false, text: "Tenggelam di antara pesan lain." },
      { yes: true, text: "Bisa, dengan kolom status yang diisi manual." },
      { yes: false, text: "Tidak mengurus pembelian ke supplier." },
    ],
  },
  {
    id: "akses",
    what: "Harga dan resep hanya terlihat oleh peran yang berhak",
    arus: "Ya. Gudang tidak menerima data harga sama sekali; resep hanya untuk manajer.",
    others: [
      { yes: false, text: "Siapa pun di grup bisa membaca semuanya." },
      { yes: false, text: "Satu tautan berbagi membuka seluruh isi file." },
      { yes: true, text: "Sebagian punya hak akses, biasanya untuk kasir." },
    ],
  },
  {
    id: "terima",
    what: "Penerimaan sebagian dan riwayat setiap pergerakan stok",
    arus: "Ya. Sisa kiriman tetap tercatat, dan stok hanya berubah lewat catatan masuk, keluar, atau opname.",
    others: [
      { yes: false, text: "Riwayat sulit dilacak ulang." },
      { yes: false, text: "Angka bisa ditimpa tanpa jejak." },
      { yes: true, text: "Sebagian mencatat stok masuk, tanpa kaitan ke pesanan." },
    ],
  },
  {
    id: "hpp",
    what: "HPP per menu ikut harga beli terbaru",
    arus: "Ya. Dihitung dari resep, susut bahan, sub-resep, dan harga rata-rata pembelian.",
    others: [
      { yes: false, text: "Tidak ada perhitungan biaya." },
      { yes: true, text: "Bisa, dengan rumus yang dirawat sendiri tiap harga berubah." },
      { yes: false, text: "Umumnya HPP diketik manual per menu." },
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
        <Reveal className="max-w-[720px]">
          <h2 id="fitur-title" className="lv-h2 text-fg">Lebih rapi dari grup chat dan spreadsheet.</h2>
          <p className="lv-lead mt-5 text-fg-muted">
            Kebanyakan dapur mengurus stok lewat pesan WhatsApp, buku catatan, dan spreadsheet yang diperbarui kalau sempat. Takar menyatukan alurnya, jadi setiap orang melihat angka yang sama.
          </p>
        </Reveal>

        {/* Desktop: one comparison table. */}
        <div className="mt-12 hidden overflow-hidden rounded-[var(--radius-card)] shadow-[inset_0_0_0_1px_var(--color-line)] lg:block">
          <table className="w-full table-fixed border-collapse text-left">
            <caption className="sr-only">Perbandingan Takar dengan grup WhatsApp, spreadsheet bersama, dan aplikasi kasir</caption>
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
                  <span className="text-[15px] font-semibold text-fg">Takar</span>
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

        {/* Phone and tablet: one block per need, Takar first. */}
        <ol className="mt-10 space-y-4 lg:hidden">
          {ROWS.map((r) => (
            <li key={r.id} className="rounded-[var(--radius-card)] p-5 shadow-[inset_0_0_0_1px_var(--color-line)]">
              <h3 className="text-[16px] leading-6 font-medium text-fg">{r.what}</h3>
              <p className="mt-3 rounded-[8px] bg-[color-mix(in_oklab,var(--color-primary)_7%,var(--color-void))] p-3 text-[14px] leading-[21px] text-fg">
                <span className="font-semibold">Takar: </span>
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
          Perbandingan per jenis alat, bukan per merek. Fitur tiap aplikasi kasir berbeda-beda. Semua yang ada di kolom Takar bisa dicoba langsung dengan akun demo.
        </p>
      </div>
    </section>
  );
}
