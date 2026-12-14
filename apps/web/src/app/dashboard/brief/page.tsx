import { Suspense } from "react";
import { BriefWorkspaceClient } from "@/components/brief/BriefWorkspaceClient";

export default function BriefPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <BriefWorkspaceClient />
    </Suspense>
  );
}
