import { Suspense } from "react";
import { ClientInterviewsClient } from "@/components/interviews/ClientInterviewsClient";

export default function InterviewsPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <ClientInterviewsClient />
    </Suspense>
  );
}
