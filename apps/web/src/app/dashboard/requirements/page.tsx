import { Suspense } from "react";
import { RequirementsWorkspaceClient } from "@/components/requirements/RequirementsWorkspaceClient";

export default function RequirementsPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <RequirementsWorkspaceClient />
    </Suspense>
  );
}
