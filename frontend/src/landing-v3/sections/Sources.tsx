import { SOURCES } from "../data/sources";

function Chips({ dup = false }: { dup?: boolean }) {
  return (
    <ul className={`flex shrink-0 gap-3 pr-3 ${dup ? "lv-marquee-dup" : ""}`} aria-hidden={dup || undefined}>
      {SOURCES.map((s) => (
        <li key={s} className="rounded-[10px] px-4 py-2 text-[15px] leading-6 whitespace-nowrap text-fg-muted shadow-[inset_0_0_0_1px_var(--color-line)]">
          {s}
        </li>
      ))}
    </ul>
  );
}

export function Sources() {
  return (
    <section aria-labelledby="sumber-title" className="border-y border-line py-8">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-5 px-4 sm:px-6 md:flex-row md:items-center md:gap-10">
        <h2 id="sumber-title" className="shrink-0 text-[15px] leading-6 text-fg">
          Tambal membaca data
          <br className="hidden md:block" /> yang sudah kamu punya
        </h2>
        {/* tabIndex lets keyboard users pause the strip by focusing it. */}
        <div className="lv-marquee min-w-0 flex-1 overflow-hidden" tabIndex={0} aria-label="Sumber data yang bisa dibaca">
          <div className="lv-marquee-track">
            <Chips />
            <Chips dup />
          </div>
        </div>
      </div>
    </section>
  );
}
