import type { Metadata } from "next";
import { Suspense } from "react";
import { RoleSelection } from "@/components/onboarding/RoleSelection";

export const metadata: Metadata = {
  title: "Get Started",
  description: "Choose how you would like to experience CLARIVO as a developer, client, or interactive demo.",
};

export default function GetStartedPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <RoleSelection />
    </Suspense>
  );
}
