import { Suspense } from "react";
import { VersionHistoryWorkspaceClient } from "@/components/history/VersionHistoryWorkspaceClient";

export default function VersionHistoryPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <VersionHistoryWorkspaceClient />
    </Suspense>
  );
}
