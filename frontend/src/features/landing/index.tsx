import { Suspense } from "react";
import dynamic from "next/dynamic";
import { MotionPrefsProvider } from "./components/MotionPrefs";
import { Nav } from "./sections/Nav";
import { Hero } from "./sections/Hero";
const ScrollDemo = dynamic(() => import("./sections/ScrollDemo").then((m) => m.ScrollDemo));
const Features = dynamic(() => import("./sections/Features").then((m) => m.Features));
import { Faq } from "./sections/Faq";
import { FinalCta, Footer, HowItWorks, Impact, Pricing, Testimonials } from "./LazySections";

/*
  ScrollDemo and Features sit right under the hero and hydrate in their own
  chunks. Sections further down hydrate only when they approach the viewport
  (see LazySections). Everything is server-rendered either way.
*/
export function LandingV3() {
  return (
    <div className="landing-v3 min-h-dvh overflow-x-clip">
      <MotionPrefsProvider>
        <Nav />
        <main id="isi">
          <Hero />
          <Suspense>
            <ScrollDemo />
          </Suspense>
          <Suspense>
            <Features />
          </Suspense>
          <HowItWorks />
          <Impact />
          <Testimonials />
          <Pricing />
          <Faq />
          <FinalCta />
        </main>
        <Footer />
      </MotionPrefsProvider>
    </div>
  );
}
