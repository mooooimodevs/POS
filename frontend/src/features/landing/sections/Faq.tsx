import { Reveal } from "../components/Reveal";
import { AccordionItem } from "../components/Accordion";
import { FAQ } from "../data/faq";

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="lv-on-paper scroll-mt-16 border-t border-ink-line bg-paper pt-20 pb-24 text-ink sm:pb-32">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,400px)_1fr] lg:gap-16">
        <div>
          <Reveal><h2 id="faq-title" className="lv-h2">Yang biasanya ditanyakan sebelum mulai.</h2></Reveal>
        </div>
        <div className="border-t border-ink-line">
          {FAQ.map((f) => (
            <AccordionItem key={f.q} title={f.q} tone="paper">
              {f.a}
            </AccordionItem>
          ))}
        </div>
      </div>
    </section>
  );
}
