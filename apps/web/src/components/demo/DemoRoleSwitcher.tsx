"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeftRight, Code2, ExternalLink, RotateCcw, User } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { redeemDemoPairFromCurrentUrl } from "@/lib/demo/pair-session";
import { getStoredDeveloperProjectId } from "@/lib/developer/selected-project";
import { useJudgeGuide } from "@/components/judge-guide/JudgeGuideProvider";

interface DemoActiveState {
  role: "DEVELOPER" | "CLIENT";
  projectId: string | null;
  projectName: string | null;
  pairedPath: string | null;
}

export function DemoRoleSwitcher() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const { clearGuide } = useJudgeGuide();
  const [state, setState] = useState<DemoActiveState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    async function sync() {
      if (typeof window === "undefined") return;
      try {
        const redeemed = await redeemDemoPairFromCurrentUrl();
        if (!alive) return;
        if (redeemed) {
          router.refresh();
        }
      } catch {
        // Fall through to normal active check
      }

      try {
        const urlProjectId = new URLSearchParams(window.location.search).get("projectId")?.trim() || null;
        const isClientPortalRoute = pathname.startsWith("/client/");
        const requestedProjectId = urlProjectId ?? (isClientPortalRoute ? null : getStoredDeveloperProjectId());
        const active = await clarivoApi.demo.active(requestedProjectId);
        if (!alive) return;
        if (active.active && active.role) {
          const preferredProjectId =
            active.role === "DEVELOPER"
              ? (urlProjectId ?? getStoredDeveloperProjectId() ?? active.project?.id ?? null)
              : (urlProjectId ?? active.project?.id ?? null);
          let resolvedPairedPath = active.pairedPath ?? null;
          if (resolvedPairedPath && preferredProjectId) {
            try {
              const pairedUrl = new URL(resolvedPairedPath, window.location.origin);
              pairedUrl.searchParams.set("projectId", preferredProjectId);
              resolvedPairedPath = `${pairedUrl.pathname}${pairedUrl.search}`;
            } catch {
              // keep original pairedPath
            }
          }
          setState({
            role: active.role,
            projectId: preferredProjectId,
            projectName: active.project?.name ?? null,
            pairedPath: resolvedPairedPath,
          });
        } else {
          setState(null);
        }
      } catch {
        if (alive) setState(null);
      }
    }
    void sync();
    const onProjectUpdated = () => {
      void sync();
    };
    window.addEventListener("clarivo:demo-project-updated", onProjectUpdated);
    return () => {
      alive = false;
      window.removeEventListener("clarivo:demo-project-updated", onProjectUpdated);
    };
  }, [pathname, router]);

  if (!state) return null;

  const isDeveloper = state.role === "DEVELOPER";
  const hasExistingProject = Boolean(state.projectId);
  const targetRole = isDeveloper ? "CLIENT" : "DEVELOPER";
  const pairedLabel = isDeveloper ? "Open Paired Client" : "Open Paired Developer";

  async function handleSwitchSameTab() {
    if (busy || !state?.projectId) return;
    setBusy(true);
    try {
      const pairedToken = state?.pairedPath
        ? (new URL(state.pairedPath, window.location.origin).searchParams.get("demoPair") ?? undefined)
        : undefined;
      const entered = await clarivoApi.demo.enterSandbox(targetRole, pairedToken);
      const liveUrlProjectId =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("projectId")?.trim() || null
          : null;
      const targetProjectId =
        (pairedToken ? entered.project.id : null) ??
        (isDeveloper ? (getStoredDeveloperProjectId() ?? liveUrlProjectId) : liveUrlProjectId) ??
        state?.projectId ??
        entered.project.id;
      const dest =
        targetRole === "CLIENT"
          ? hasExistingProject
            ? `/client/dashboard?projectId=${encodeURIComponent(targetProjectId)}`
            : `/client/intake?projectId=${encodeURIComponent(targetProjectId)}`
          : `/dashboard${targetProjectId ? `?projectId=${encodeURIComponent(targetProjectId)}` : ""}`;
      router.push(dest);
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
      className="fixed bottom-3 left-1/2 z-40 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/90 bg-white/92 px-2.5 py-1.5 text-[11px] shadow-[0_14px_34px_-12px_rgba(37,99,235,0.28)] backdrop-blur-xl sm:bottom-4 sm:gap-2 sm:px-3 sm:py-2 sm:text-[12px]"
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
        disabled={busy || !hasExistingProject}
        aria-disabled={!hasExistingProject}
        title={!hasExistingProject ? "Create or select a project before switching roles" : undefined}
        onClick={() => void handleSwitchSameTab()}
        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <ArrowLeftRight className="h-3 w-3" />
        <span>Switch to {isDeveloper ? "Client" : "Developer"}</span>
      </button>

      {state.pairedPath ? (
        <a
          href={state.pairedPath}
          target="_blank"
          rel="noopener"
          title={`${pairedLabel} in a new tab (or right-click to open in Incognito)`}
          className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 font-semibold text-indigo-700 transition hover:bg-indigo-100"
        >
          <ExternalLink className="h-3 w-3" />
          <span>{pairedLabel}</span>
        </a>
      ) : null}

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
