import { Suspense } from "react";
import { ClientsCollaborationWorkspaceClient } from "@/components/clients/ClientsCollaborationWorkspaceClient";

export default function ClientsCollaborationPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <ClientsCollaborationWorkspaceClient />
    </Suspense>
  );
}
