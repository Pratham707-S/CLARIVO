import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoveryStudioClient } from "@/components/discovery/DiscoveryStudioClient";

export const metadata: Metadata = {
  title: "Discovery Studio",
  description:
    "Understand client requests, inspect AI-discovered requirements and evidence, and resolve scope clarity.",
};

export default function DiscoveryPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <DiscoveryStudioClient />
    </Suspense>
  );
}
