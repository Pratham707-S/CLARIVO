import { Suspense } from "react";
import { BlueprintStudioClient } from "@/components/blueprint/BlueprintStudioClient";

export default function BlueprintPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <BlueprintStudioClient />
    </Suspense>
  );
}
