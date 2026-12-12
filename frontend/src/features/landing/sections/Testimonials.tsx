import { PLACEHOLDER_LABEL, TESTIMONIALS, initials } from "../data/testimonials";

/*
  All quotes visible at once in a plain grid: nothing to scroll, drag or wait
  for. Placeholder slots stay labelled until real interviews come in.
*/
export function Testimonials() {
  return (
    <section id="testimoni" aria-labelledby="testi-title" className="scroll-mt-20 py-24 sm:py-32">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="max-w-[640px]">
          <h2 id="testi-title" className="lv-h2 text-fg">Cerita dari pemilik usaha kuliner.</h2>
          <p className="lv-lead mt-5 text-fg-muted">
            Kami sedang mewawancarai pemilik warung dan kedai. Kutipan mereka dipasang di sini setelah mereka memberi izin tertulis. Sampai saat itu, kartu di bawah masih kosong.
          </p>
        </div>

        <ul className="mt-12 grid gap-4 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <li key={t.id}>
              <figure className="flex h-full flex-col rounded-[var(--radius-card)] bg-void-2 p-6 shadow-[inset_0_0_0_1px_var(--color-line)]">
                {t.isPlaceholder ? <p className="lv-label mb-4 self-start rounded-[6px] bg-void-3 px-2 py-0.5 text-fg-muted">{PLACEHOLDER_LABEL}</p> : null}
                <blockquote className="text-[17px] leading-[27px] text-fg">“{t.quote}”</blockquote>
                <p className="mt-4 text-[15px] leading-6 font-medium text-primary-text">{t.metric}</p>
                <figcaption className="mt-auto flex items-center gap-3 border-t border-line pt-5">
                  <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-void-3 text-[13px] font-medium text-fg">
                    {initials(t.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] leading-5 font-medium text-fg">{t.name}</span>
                    <span className="block text-[14px] leading-5 text-fg-muted">{t.business}, {t.city}</span>
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
