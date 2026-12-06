import { Suspense } from "react";
import { TelegramIntegrationClient } from "@/components/telegram/TelegramIntegrationClient";

export default function TelegramPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <TelegramIntegrationClient />
    </Suspense>
  );
}
