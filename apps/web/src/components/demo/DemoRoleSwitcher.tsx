"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeftRight, Code2, ExternalLink, RotateCcw, User } from "lucide-react";
import {
  activateDemoRoleInTab,
  clearDemoSandbox,
  getActiveDemoTabSession,
  loadDemoSandbox,
  type ActiveDemoTabSession,
} from "@/lib/demo/sandbox";
import { useJudgeGuide } from "@/components/judge-guide/JudgeGuideProvider";

export function DemoRoleSwitcher() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const { clearGuide } = useJudgeGuide();
  const [session, setSession] = useState<ActiveDemoTabSession | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requestedRole = params.get("demoRole")?.toUpperCase();
    const sandbox = loadDemoSandbox();

    if (sandbox && (requestedRole === "DEVELOPER" || requestedRole === "CLIENT")) {
      const next = activateDemoRoleInTab(sandbox, requestedRole);
      setSession(next);
      params.delete("demoRole");
      const rest = params.toString();
      const nextUrl = rest ? `${window.location.pathname}?${rest}` : window.location.pathname;
      window.history.replaceState({}, "", nextUrl);
      return;
    }

    setSession(getActiveDemoTabSession());
  }, [pathname]);

  if (!session) return null;

  const isDeveloper = session.role === "DEVELOPER";
  const targetRole = isDeveloper ? "CLIENT" : "DEVELOPER";
  const targetPath = isDeveloper ? "/client/home" : "/dashboard";
  const newTabUrl = `${targetPath}?demoRole=${targetRole.toLowerCase()}`;

  function handleSwitchSameTab() {
    const sandbox = loadDemoSandbox();
    if (!sandbox) {
      clearDemoSandbox();
      router.push("/get-started");
      return;
    }
    const next = activateDemoRoleInTab(sandbox, targetRole);
    setSession(next);
    router.push(targetPath);
    router.refresh();
  }

  function handleOpenOtherTab() {
    if (typeof window === "undefined") return;
    window.open(newTabUrl, "_blank", "noopener");
  }

  function handleResetDemo() {
    clearDemoSandbox();
    clearGuide();
    setSession(null);
    router.push("/get-started");
    router.refresh();
  }

  return (
    <aside
      aria-label="Judge Demo Role Switcher"
      className="fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/90 bg-white/92 px-3 py-2 text-[12px] shadow-[0_14px_34px_-12px_rgba(37,99,235,0.28)] backdrop-blur-xl"
    >
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-bold ${
          isDeveloper ? "bg-blue-50 text-[#2563EB]" : "bg-violet-50 text-[#7047EB]"
        }`}
      >
        {isDeveloper ? <Code2 className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
        <span>Demo: {isDeveloper ? "Developer" : "Client"}</span>
      </span>

      <button
        type="button"
        onClick={handleSwitchSameTab}
        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
      >
        <ArrowLeftRight className="h-3 w-3" />
        <span>Switch to {isDeveloper ? "Client" : "Developer"}</span>
      </button>

      <button
        type="button"
        onClick={handleOpenOtherTab}
        title={`Open ${isDeveloper ? "Client" : "Developer"} Demo in a separate tab`}
        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 font-semibold text-indigo-700 transition hover:bg-indigo-100"
      >
        <ExternalLink className="h-3 w-3" />
        <span className="hidden sm:inline">Open {isDeveloper ? "Client" : "Developer"} Tab</span>
      </button>

      <button
        type="button"
        onClick={handleResetDemo}
        title="Reset Demo Sandbox"
        aria-label="Reset Demo"
        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
      >
        <RotateCcw className="h-3 w-3" />
      </button>
    </aside>
  );
}
