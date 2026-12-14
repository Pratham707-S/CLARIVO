import { Suspense } from "react";
import { ConnectDeveloperClient } from "@/components/client/ConnectDeveloperClient";

export default function ConnectDeveloperPage() {
  return <Suspense fallback={<div className="min-h-dvh bg-[#F6F8FF]" />}><ConnectDeveloperClient /></Suspense>;
}
