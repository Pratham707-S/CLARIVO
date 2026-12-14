"use client";

import { CenterLightBeam } from "@/components/backgrounds/CenterLightBeam";
import { ExperimentABackground } from "@/components/backgrounds/ExperimentABackground";
import { FeaturesSection } from "@/components/marketing/features/FeaturesSection";
import { FooterSection } from "@/components/marketing/footer/FooterSection";
import { AudienceStrip } from "@/components/marketing/hero/AudienceStrip";
import { HeroShowcase } from "@/components/marketing/hero/HeroShowcase";
import { HeroTypography } from "@/components/marketing/hero/HeroTypography";
import { MarqueeSection } from "@/components/marketing/marquee/MarqueeSection";
import { Navbar } from "@/components/marketing/navbar/Navbar";
import { BillingPlansSection } from "@/components/marketing/pricing/BillingPlansSection";
import { ProblemStorySection } from "@/components/marketing/problem/ProblemStorySection";

export default function MarketingHomePage() {
  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden">
      <ExperimentABackground paused />
      <CenterLightBeam refined className="top-[285px] sm:top-[325px] lg:top-[340px] z-0" />
      <Navbar />
      <main>
        <HeroTypography />
        <HeroShowcase />
        <AudienceStrip />
        <ProblemStorySection />
        <FeaturesSection />
        <MarqueeSection />
        <BillingPlansSection />
      </main>
      <FooterSection />
    </div>
  );
}
