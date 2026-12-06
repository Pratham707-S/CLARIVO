import { Suspense } from "react";
import { SettingsWorkspaceClient } from "@/components/settings/SettingsWorkspaceClient";

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <SettingsWorkspaceClient />
    </Suspense>
  );
}
