import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormCard } from "@/components/onboarding/AuthFormCard";

export const metadata: Metadata = {
  title: "Create Account",
};

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <AuthFormCard mode="signup" />
    </Suspense>
  );
}
