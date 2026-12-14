import { Suspense } from "react";
import { AIAnalystClient } from "@/components/analyst/AIAnalystClient";

export default function AIAnalystPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <AIAnalystClient />
    </Suspense>
  );
}
