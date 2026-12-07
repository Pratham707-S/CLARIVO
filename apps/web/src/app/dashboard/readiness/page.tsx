import { Suspense } from "react";
import { ReadinessWorkspaceClient } from "@/components/readiness/ReadinessWorkspaceClient";

export default function ReadinessPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <ReadinessWorkspaceClient />
    </Suspense>
  );
}
