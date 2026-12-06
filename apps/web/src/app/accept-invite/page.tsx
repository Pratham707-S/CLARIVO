import { Suspense } from "react";
import { AcceptInviteClient } from "@/components/onboarding/AcceptInviteClient";

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#f6f8ff]" />}>
      <AcceptInviteClient />
    </Suspense>
  );
}
