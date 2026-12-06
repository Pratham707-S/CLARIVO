import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormCard } from "@/components/onboarding/AuthFormCard";

export const metadata: Metadata = {
  title: "Sign In",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <AuthFormCard mode="login" />
    </Suspense>
  );
}
