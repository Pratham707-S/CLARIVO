"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FolderKanban, Loader2, RefreshCw, Users } from "lucide-react";
import { clarivoApi, type AuthUser, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientProjectAccessRequestsPanel } from "@/components/client/ClientProjectAccessRequestsPanel";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";

type DeveloperConnection = Awaited<
  ReturnType<typeof clarivoApi.connections.clientDeveloperConnections>
>["connections"][number];

export function ClientAccountHome() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [connections, setConnections] = useState<DeveloperConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guidanceOpen, setGuidanceOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [me, projectResult, connectionResult] = await Promise.all([
        clarivoApi.auth.me(),
        clarivoApi.projects.list(undefined, "client"),
        clarivoApi.connections.clientDeveloperConnections(),
      ]);
      if (me.user.role !== "CLIENT") {
        router.replace("/dashboard");
        return;
      }
      setUser(me.user);
      setProjects(projectResult.projects);
      setConnections(connectionResult.connections);
    } catch (cause) {
      if (cause instanceof ClarivoApiError && cause.status === 401) {
        router.replace("/login?role=client&next=/client/home");
        return;
      }
      setError("We couldn’t load your workspace. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ClientShell
      title="My Workspace"
      subtitle="Your projects and developer connections."
      hideHeaderNextStep
      selectedProjectId={projects[0]?.id ?? null}
      projectName={projects[0]?.name ?? null}
    >
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#4F46E5]">Client workspace</p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#10152E]">
              {user?.name ? `Welcome, ${user.name}` : "Your projects"}
            </h2>
            <p className="mt-2 text-sm text-[#526080]">Choose a project or start a new conversation with CLARIVO.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white bg-white/85 px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm disabled:opacity-60"
            >
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
            {projects.length > 0 ? (
              <Link
                href="/client"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] transition hover:brightness-105"
              >
                Start New Project <ArrowRight className="h-4 w-4" />
              </Link>
            ) : null}
          </div>
        </div>

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="My Workspace"
          purpose="See all of your projects, pending developer access requests, and connected developers in one place."
          actionRequired={
            projects.length === 0
              ? "Start your first project with CLARIVO AI."
              : "Open a project to continue AI Discovery or connect with a developer."
          }
          connectionHeading="What reaches your developer"
          connectionDetail="Your projects stay private to you until you explicitly send a connection request or accept a developer's access request."
          nextStep={
            projects.length === 0
              ? "Start AI Discovery to describe what you want to build."
              : "Open Project Overview or Connect Developer for your selected project."
          }
          primaryAction={
            projects.length === 0
              ? { href: "/client/intake", label: "Start AI Discovery" }
              : { href: `/client/dashboard?projectId=${encodeURIComponent(projects[0]!.id)}`, label: "Open Project Overview" }
          }
        />

        {!loading && !error ? <ClientProjectAccessRequestsPanel onChanged={() => void load()} /> : null}

        {error ? (
          <GlassCard className="p-5" role="alert">
            <p className="text-sm font-medium text-rose-700">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 text-sm font-semibold text-indigo-700 underline"
            >
              Try again
            </button>
          </GlassCard>
        ) : loading ? (
          <div className="flex min-h-48 items-center justify-center text-sm text-slate-600">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading your workspace…
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.8fr)]">
            <section aria-labelledby="client-projects-title">
              <div className="mb-3 flex items-center justify-between">
                <h3 id="client-projects-title" className="text-lg font-bold text-[#10152E]">
                  My Projects
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  {projects.length} {projects.length === 1 ? "project" : "projects"}
                </span>
              </div>
              {projects.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {projects.map((project) => (
                    <GlassCard key={project.id} className="p-5">
                      <div className="flex items-start gap-3">
                        <span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                          <FolderKanban className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="truncate font-bold text-slate-900">{project.name}</h4>
                          <p className="mt-1 text-xs text-slate-500">Your project space</p>
                        </div>
                      </div>
                      <Link
                        href={`/client/dashboard?projectId=${encodeURIComponent(project.id)}`}
                        className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline"
                      >
                        Open project <ArrowRight className="h-4 w-4" />
                      </Link>
                    </GlassCard>
                  ))}
                </div>
              ) : (
                <GlassCard className="p-7 text-center">
                  <FolderKanban className="mx-auto h-8 w-8 text-indigo-500" />
                  <h4 className="mt-3 font-bold text-slate-900">No projects yet</h4>
                  <p className="mt-1 text-sm text-slate-600">
                    Start with your idea. You can connect a developer at any time.
                  </p>
                  <Link
                    href="/client"
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    Start your first project <ArrowRight className="h-4 w-4" />
                  </Link>
                </GlassCard>
              )}
            </section>

            <section aria-labelledby="connected-developers-title">
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-600" />
                <h3 id="connected-developers-title" className="text-lg font-bold text-[#10152E]">
                  Connected Developers
                </h3>
              </div>
              <GlassCard className="p-5">
                {connections.length ? (
                  <ul className="space-y-3">
                    {connections.map((connection) => (
                      <li key={connection.id} className="rounded-xl border border-white bg-white/70 p-3">
                        <p className="font-semibold text-slate-900">
                          {connection.developer.workspaceName ?? connection.developer.name ?? "Developer workspace"}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {connection.developer.name ?? "Developer"}
                          {connection.developer.workspaceHandle ? ` · @${connection.developer.workspaceHandle}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <>
                    <p className="text-sm leading-relaxed text-slate-600">
                      No developer is connected to your account yet. Browse discoverable developers at any time.
                    </p>
                    <Link
                      href={
                        projects[0]
                          ? `/client/connect-developer?projectId=${encodeURIComponent(projects[0].id)}`
                          : "/client/connect-developer"
                      }
                      className="mt-3 inline-flex text-sm font-semibold text-indigo-700 underline"
                    >
                      Browse developers
                    </Link>
                  </>
                )}
              </GlassCard>
            </section>
          </div>
        )}
      </div>
    </ClientShell>
  );
}
