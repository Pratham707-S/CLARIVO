import { Suspense } from "react";
import { ClientConnectDeveloperDirectory } from "@/components/client/ClientConnectDeveloperDirectory";

export default function ClientConnectDeveloperPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F8FF]" />}>
      <ClientConnectDeveloperDirectory />
    </Suspense>
  );
}
