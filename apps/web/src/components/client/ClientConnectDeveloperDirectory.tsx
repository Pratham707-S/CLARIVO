"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Loader2, Users } from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientDeveloperConnectionPanel } from "@/components/client/ClientDeveloperConnectionPanel";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { clarivoApi, type ProjectSummary } from "@/lib/api/endpoints";

export function ClientConnectDeveloperDirectory() {
  const router = useRouter();
  const params = useSearchParams();
  const requestedProjectId = params.get("projectId");
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([clarivoApi.auth.me(), clarivoApi.projects.list(undefined, "client")])
      .then(([me, result]) => {
        if (me.user.role !== "CLIENT") {
          router.replace("/dashboard");
          return;
        }
        if (!alive) return;
        setProjects(result.projects);
        setSelectedProjectId(
          (requestedProjectId && result.projects.some((project) => project.id === requestedProjectId)
            ? requestedProjectId
            : result.projects[0]?.id) ?? null,
        );
      })
      .catch(() => {
        if (alive) setError("Sign in as a Client to browse and connect with a developer.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [requestedProjectId, router]);

  const project = projects.find((item) => item.id === selectedProjectId);
  return (
    <ClientShell
      title="Connect with a Developer"
      subtitle="Choose a developer and decide which project you want to share."
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={(id) => {
        setSelectedProjectId(id);
        router.replace(`/client/connect-developer?projectId=${encodeURIComponent(id)}`);
      }}
    >
      <div className="mx-auto w-full max-w-4xl space-y-4">
        <GlassCard className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[#10152E]">Browse discoverable developers</h2>
              <p className="mt-1 text-sm text-[#526080]">
                You can browse without knowing a name. Your project is shared only after you choose it and consent to
                the request.
              </p>
            </div>
          </div>
        </GlassCard>
        {loading ? (
          <div className="flex min-h-32 items-center justify-center text-sm text-slate-600">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading your projects…
          </div>
        ) : error ? (
          <GlassCard className="p-5" role="alert">
            <p className="text-sm text-rose-700">{error}</p>
          </GlassCard>
        ) : project ? (
          <>
            <p className="text-sm text-slate-600">
              Project to share: <strong>{project.name}</strong>
            </p>
            <ClientDeveloperConnectionPanel key={project.id} project={project} initialOpen />
          </>
        ) : (
          <GlassCard className="p-7 text-center">
            <h2 className="font-bold text-slate-900">Start a project before sharing</h2>
            <p className="mt-1 text-sm text-slate-600">
              Create your project first. You can choose a developer while discovery is in progress.
            </p>
            <Link
              href="/client"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2.5 text-sm font-semibold text-white"
            >
              Start a project <ArrowRight className="h-4 w-4" />
            </Link>
          </GlassCard>
        )}
      </div>
    </ClientShell>
  );
}
