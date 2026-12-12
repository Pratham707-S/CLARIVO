"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeftRight, Check, Code2, Copy, ExternalLink, RotateCcw, User } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { useJudgeGuide } from "@/components/judge-guide/JudgeGuideProvider";

interface DemoActiveState {
  role: "DEVELOPER" | "CLIENT";
  sandboxCode: string | null;
  projectId: string | null;
  projectName: string | null;
}

export function DemoRoleSwitcher() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const { clearGuide } = useJudgeGuide();
  const [state, setState] = useState<DemoActiveState | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedPair, setCopiedPair] = useState(false);

  useEffect(() => {
    let alive = true;
    async function sync() {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      const demoPair = params.get("demoPair")?.trim();
      const rawRole = params.get("demoRole")?.trim().toUpperCase();

      if (demoPair && (rawRole === "DEVELOPER" || rawRole === "CLIENT")) {
        try {
          const entered = await clarivoApi.demo.enterSandbox(rawRole, demoPair);
          if (!alive) return;
          setState({
            role: entered.role,
            sandboxCode: entered.sandboxCode ?? null,
            projectId: entered.project.id,
            projectName: entered.project.name,
          });
          params.delete("demoPair");
          params.delete("demoRole");
          const rest = params.toString();
          const nextUrl = rest ? `${window.location.pathname}?${rest}` : window.location.pathname;
          window.location.replace(nextUrl);
          return;
        } catch {
          // Fall through to normal active check
        }
      }

      try {
        const active = await clarivoApi.demo.active();
        if (!alive) return;
        if (active.active && active.role) {
          setState({
            role: active.role,
            sandboxCode: active.sandboxCode ?? null,
            projectId: active.project?.id ?? null,
            projectName: active.project?.name ?? null,
          });
        } else {
          setState(null);
        }
      } catch {
        if (alive) setState(null);
      }
    }
    void sync();
    return () => {
      alive = false;
    };
  }, [pathname, router]);

  if (!state) return null;

  const isDeveloper = state.role === "DEVELOPER";
  const targetRole = isDeveloper ? "CLIENT" : "DEVELOPER";

  async function buildPairedTargetUrl(): Promise<string> {
    const pair = await clarivoApi.demo.issuePairLink();
    if (targetRole === "CLIENT") {
      return `/client/intake?projectId=${encodeURIComponent(pair.projectId)}&demoPair=${encodeURIComponent(pair.pairToken)}&demoRole=client`;
    }
    return `/dashboard?demoPair=${encodeURIComponent(pair.pairToken)}&demoRole=developer`;
  }

  async function handleSwitchSameTab() {
    if (busy) return;
    setBusy(true);
    try {
      const entered = await clarivoApi.demo.enterSandbox(targetRole);
      setState({
        role: entered.role,
        sandboxCode: entered.sandboxCode ?? null,
        projectId: entered.project.id,
        projectName: entered.project.name,
      });
      const dest =
        targetRole === "CLIENT"
          ? `/client/intake?projectId=${encodeURIComponent(entered.project.id)}`
          : "/dashboard";
      router.push(dest);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenOtherTab() {
    if (busy || typeof window === "undefined") return;
    setBusy(true);
    try {
      const url = await buildPairedTargetUrl();
      window.open(url, "_blank", "noopener");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyPairLink() {
    if (busy || typeof window === "undefined") return;
    setBusy(true);
    try {
      const path = await buildPairedTargetUrl();
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopiedPair(true);
      window.setTimeout(() => setCopiedPair(false), 2000);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetDemo() {
    if (busy) return;
    setBusy(true);
    try {
      await clarivoApi.demo.reset();
      clearGuide();
      setState(null);
      router.push("/get-started");
      router.refresh();
    } finally {
      setBusy(false);
    }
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
        {state.sandboxCode ? (
          <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10.5px] tracking-wider text-slate-600">
            #{state.sandboxCode}
          </span>
        ) : null}
      </span>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleSwitchSameTab()}
        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-60"
      >
        <ArrowLeftRight className="h-3 w-3" />
        <span>Switch to {isDeveloper ? "Client" : "Developer"}</span>
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleOpenOtherTab()}
        title={`Open ${isDeveloper ? "Client" : "Developer"} Demo in a separate tab`}
        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
      >
        <ExternalLink className="h-3 w-3" />
        <span className="hidden sm:inline">Open {isDeveloper ? "Client" : "Developer"} Tab</span>
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleCopyPairLink()}
        title={`Copy paired ${isDeveloper ? "Client" : "Developer"} Demo link for another browser or incognito window`}
        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-60"
      >
        {copiedPair ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
        <span className="hidden md:inline">
          {copiedPair ? "Copied Link" : `Copy ${isDeveloper ? "Client" : "Developer"} Link`}
        </span>
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleResetDemo()}
        title="Reset Demo Sandbox"
        aria-label="Reset Demo"
        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60"
      >
        <RotateCcw className="h-3 w-3" />
      </button>
    </aside>
  );
}
