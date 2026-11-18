import { MotionPrefsProvider } from "./components/MotionPrefs";
import { ShaderHost } from "./shaders/ShaderHost";
import { Nav } from "./sections/Nav";
import { Hero } from "./sections/Hero";
import { Sources } from "./sections/Sources";
import { DemoVideo } from "./sections/DemoVideo";
import { Features } from "./sections/Features";
import { HowItWorks } from "./sections/HowItWorks";
import { Impact } from "./sections/Impact";
import { Testimonials } from "./sections/Testimonials";
import { Pricing } from "./sections/Pricing";
import { Faq } from "./sections/Faq";
import { FinalCta } from "./sections/FinalCta";
import { Footer } from "./sections/Footer";

export function LandingV3() {
  return (
    <div className="landing-v3 min-h-dvh overflow-x-clip">
      <MotionPrefsProvider>
        <ShaderHost>
          <Nav />
          <main id="isi">
            <Hero />
            <Sources />
            <DemoVideo />
            <Features />
            <HowItWorks />
            <Impact />
            <Testimonials />
            <Pricing />
            <Faq />
            <FinalCta />
          </main>
          <Footer />
        </ShaderHost>
      </MotionPrefsProvider>
    </div>
  );
}
