"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { whenNear } from "./lib/whenNear";

/*
  Below-the-fold client sections. Server-rendered in full; on the client the
  loader waits for whenNear() before fetching the chunk, so React keeps the
  server HTML and hydrates the section only when it approaches the viewport.
  Each one sits in its own <Suspense>: without it the pending lazy suspends
  the whole root and React keeps retrying hydration from the top.
*/
const lazyNear = <T,>(selector: string, load: () => Promise<T>) => dynamic(() => whenNear(selector).then(load) as Promise<React.ComponentType>);

const HowItWorksLazy = lazyNear("#cara-kerja", () => import("./sections/HowItWorks").then((m) => m.HowItWorks));
const ImpactLazy = lazyNear("#dampak", () => import("./sections/Impact").then((m) => m.Impact));
const TestimonialsLazy = lazyNear("#testimoni", () => import("./sections/Testimonials").then((m) => m.Testimonials));
const PricingLazy = lazyNear("#harga", () => import("./sections/Pricing").then((m) => m.Pricing));
const FinalCtaLazy = lazyNear("#mulai", () => import("./sections/FinalCta").then((m) => m.FinalCta));
const FooterLazy = lazyNear("#kaki", () => import("./sections/Footer").then((m) => m.Footer));

export const HowItWorks = () => <Suspense><HowItWorksLazy /></Suspense>;
export const Impact = () => <Suspense><ImpactLazy /></Suspense>;
export const Testimonials = () => <Suspense><TestimonialsLazy /></Suspense>;
export const Pricing = () => <Suspense><PricingLazy /></Suspense>;
export const FinalCta = () => <Suspense><FinalCtaLazy /></Suspense>;
export const Footer = () => <Suspense><FooterLazy /></Suspense>;
