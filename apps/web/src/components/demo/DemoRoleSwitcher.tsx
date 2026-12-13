"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeftRight, ChevronLeft, Code2, ExternalLink, RotateCcw, User, X } from "lucide-react";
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
  const [open, setOpen] = useState(false);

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
      className="fixed right-3 top-1/2 z-40 -translate-y-1/2"
    >
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/95 bg-white/92 px-3 py-2 text-[11.5px] font-semibold text-[#10152E] shadow-[0_10px_28px_-8px_rgba(37,99,235,0.32)] backdrop-blur-xl transition hover:border-[#2563EB]/40 hover:text-[#2563EB]"
        >
          <ChevronLeft className="h-3.5 w-3.5 text-[#4F46E5]" />
          {isDeveloper ? <Code2 className="h-3.5 w-3.5 text-[#2563EB]" /> : <User className="h-3.5 w-3.5 text-[#7047EB]" />}
          <span>Demo Controls</span>
        </button>
      ) : (
        <div className="w-[230px] space-y-2 rounded-2xl border border-white/95 bg-white/95 p-3 text-[12px] shadow-[0_18px_42px_-12px_rgba(37,99,235,0.34)] backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isDeveloper ? "bg-blue-50 text-[#2563EB]" : "bg-violet-50 text-[#7047EB]"
              }`}
            >
              {isDeveloper ? <Code2 className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
              <span>Demo: {isDeveloper ? "Developer" : "Client"}</span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Collapse Demo Controls"
              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            disabled={busy || !hasExistingProject}
            aria-disabled={!hasExistingProject}
            title={!hasExistingProject ? "Create or select a project before switching roles" : undefined}
            onClick={() => void handleSwitchSameTab()}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Switch to {isDeveloper ? "Client" : "Developer"}</span>
          </button>

          {state.pairedPath ? (
            <a
              href={state.pairedPath}
              target="_blank"
              rel="noopener"
              title={`${pairedLabel} in a new tab (or right-click to open in Incognito)`}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-2 font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{pairedLabel}</span>
            </a>
          ) : null}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetDemo()}
            title="Reset Demo Sandbox"
            aria-label="Reset Demo"
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-semibold text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Demo</span>
          </button>
        </div>
      )}
    </aside>
  );
}
