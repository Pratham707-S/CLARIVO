import { Suspense } from "react";
import { ClientEntryClient } from "@/components/client/ClientEntryClient";

export default function ClientEntryPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#f6f8ff]" />}>
      <ClientEntryClient />
    </Suspense>
  );
}
