import { Suspense } from "react";
import { ReportsWorkspaceClient } from "@/components/reports/ReportsWorkspaceClient";

export default function ReportsPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <ReportsWorkspaceClient />
    </Suspense>
  );
}
