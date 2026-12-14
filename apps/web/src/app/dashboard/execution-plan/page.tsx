import { Suspense } from "react";
import { ExecutionPlanWorkspaceClient } from "@/components/execution-plan/ExecutionPlanWorkspaceClient";

export default function ExecutionPlanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <ExecutionPlanWorkspaceClient />
    </Suspense>
  );
}
