"use client";

import { useCallback, useEffect, useState } from "react";
import { clarivoApi, type AuthUser, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { projectPortalApi } from "@/lib/api/portal-endpoints";
import { publicIntakeApi } from "@/lib/api/intake-endpoints";
import type { ClientActionItem, ClientViewResponse, InterviewSessionView } from "@/lib/api/client-portal";
import {
  loadStoredIntakeSession,
  saveStoredIntakeSession,
  type StoredIntakeSession,
} from "@/lib/client/intake-session-store";
import { requestedClientProjectId } from "@/lib/client/select-client-project";

export interface ClientPortalState {
  loading: boolean;
  error: string | null;
  user: AuthUser | null;
  projects: ProjectSummary[];
  selectedProjectId: string | null;
  setSelectedProjectId: (id: string) => void;
  clientView: ClientViewResponse | null;
  actions: ClientActionItem[];
  intakeSession: StoredIntakeSession | null;
  refresh: () => Promise<void>;
}

export function buildPublicSessionActions(session: InterviewSessionView): ClientActionItem[] {
  const actions: ClientActionItem[] = [];
  if (session.status !== "COMPLETED") {
    actions.push({
      id: `interview:${session.id}`,
      type: "CONTINUE_INTERVIEW",
      status: "OPEN",
      description: "Continue the project discovery conversation.",
      sourceId: session.id,
    });
  }
  for (const question of session.questions ?? []) {
    if (question.status !== "SKIPPED") continue;
    actions.push({
      id: `skipped-question:${question.id}`,
      type: "REVISIT_SKIPPED_QUESTION",
      status: "OPEN",
      description: `You left this question open: ${question.question}`,
      sourceId: question.id,
      questionId: question.id,
      sessionId: session.id,
      expectedStateVersion: session.stateVersion,
    });
  }
  return actions;
}

export function useClientPortalData(): ClientPortalState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [clientView, setClientView] = useState<ClientViewResponse | null>(null);
  const [actions, setActions] = useState<ClientActionItem[]>([]);
  const [intakeSession, setIntakeSession] = useState<StoredIntakeSession | null>(null);

  const loadData = useCallback(async (preferredProjectId?: string | null, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    const stored = loadStoredIntakeSession();
    setIntakeSession(stored);

    // Public intake sessions are authorized by their one-time session token,
    // not by the authenticated project list. Keep that project context intact.
    if (stored?.mode === "public" && stored.sessionToken && (!preferredProjectId || stored.projectId === preferredProjectId)) {
      try {
        const [fresh, viewData] = await Promise.all([
          publicIntakeApi.session(stored.sessionId, stored.sessionToken),
          publicIntakeApi.clientView(stored.sessionId, stored.sessionToken).catch(() => null),
        ]);
        const refreshed: StoredIntakeSession = {
          ...stored,
          session: fresh.session,
          ...(viewData?.requirements ? { requirements: viewData.requirements } : {}),
          ...(viewData?.report !== undefined ? { report: viewData.report } : {}),
          updatedAt: new Date().toISOString(),
        };
        saveStoredIntakeSession(refreshed);
        setIntakeSession(refreshed);
        setProjects([
          {
            id: stored.projectId,
            name: viewData?.project?.name ?? stored.projectName,
            role: "CLIENT",
            createdAt: viewData?.project?.createdAt ?? stored.updatedAt,
          },
        ]);
        setSelectedProjectId(stored.projectId);
        setUser(null);
        setClientView(viewData);
        const sessionActions = buildPublicSessionActions(fresh.session);
        const clarificationActions: ClientActionItem[] = (viewData?.clarifications ?? []).map((item) => ({
          id: `clarification:${item.id}`,
          type: "ANSWER_CLARIFICATION",
          status: item.status,
          description: item.question,
          sourceId: item.id,
        }));
        const snapshotAction: ClientActionItem[] =
          viewData?.latestSharedSnapshot &&
          viewData.agreement?.decisions?.find((d) => d.party === "CLIENT")?.decision !== "APPROVED"
            ? [
                {
                  id: `agreement:${viewData.latestSharedSnapshot.id}`,
                  type: "REVIEW_AGREEMENT",
                  status: "OPEN",
                  description: `Review shared project brief v${viewData.latestSharedSnapshot.version}.`,
                  sourceId: viewData.latestSharedSnapshot.id,
                },
              ]
            : [];
        setActions([...sessionActions, ...clarificationActions, ...snapshotAction]);
        setLoading(false);
        return;
      } catch (err) {
        setProjects([]);
        setClientView(null);
        setActions([]);
        setError(
          err instanceof ClarivoApiError && (err.status === 401 || err.status === 403)
            ? "This intake session has expired. Request a new authorized project link."
            : "We couldn't refresh this intake session. Please retry.",
        );
        setLoading(false);
        return;
      }
    }

    let authenticatedUser: AuthUser | null = null;
    try {
      const me = await clarivoApi.auth.me();
      authenticatedUser = me.user;
      setUser(me.user);
    } catch (err) {
      setUser(null);
      setProjects([]);
      setClientView(null);
      setActions([]);
      if (err instanceof ClarivoApiError && (err.status === 401 || err.status === 403)) {
        setLoading(false);
        return;
      }
      if (!stored) {
        setError("We couldn't verify your session. Please try again.");
      }
      setLoading(false);
      return;
    }

    if (!authenticatedUser) {
      setLoading(false);
      return;
    }

    try {
      const listRes = await clarivoApi.projects.list(undefined, "client");
      const allProjects = listRes.projects;
      setProjects(allProjects);

      const activeId =
        preferredProjectId && allProjects.some((p) => p.id === preferredProjectId)
          ? preferredProjectId
          : (allProjects[0]?.id ?? null);

      setSelectedProjectId(activeId);

      if (activeId) {
        try {
          const [viewData, actionsData] = await Promise.all([
            projectPortalApi.clientView(activeId) as Promise<ClientViewResponse>,
            projectPortalApi.actions(activeId) as Promise<{ actions: ClientActionItem[] }>,
          ]);
          setClientView(viewData);
          setActions(actionsData.actions ?? []);
        } catch (err) {
          if (err instanceof ClarivoApiError && err.status === 403) {
            // User may be OWNER rather than CLIENT on this project; keep non-clientView project metadata
            setClientView(null);
            setActions([]);
          } else {
            setClientView(null);
            setActions([]);
            setError("We couldn't load your project information. Please try again.");
          }
        }
      } else {
        setClientView(null);
        setActions([]);
      }
    } catch (err) {
      setProjects([]);
      setClientView(null);
      setActions([]);
      setError(
        err instanceof ClarivoApiError && err.status === 403
          ? "This account is not authorized for the Client Portal."
          : "We couldn't load your project information. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const requestedProjectId = typeof window === "undefined" ? null : requestedClientProjectId(window.location.href);
    void loadData(requestedProjectId);

    const syncSilently = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void loadData(requestedProjectId, true);
      }
    };
    window.addEventListener("focus", syncSilently);
    document.addEventListener("visibilitychange", syncSilently);
    const timer = window.setInterval(syncSilently, 15000);
    return () => {
      window.removeEventListener("focus", syncSilently);
      document.removeEventListener("visibilitychange", syncSilently);
      window.clearInterval(timer);
    };
  }, [loadData]);

  const handleSelectProject = useCallback(
    (id: string) => {
      setSelectedProjectId(id);
      void loadData(id);
    },
    [loadData],
  );

  const refresh = useCallback(() => loadData(selectedProjectId), [loadData, selectedProjectId]);

  return {
    loading,
    error,
    user,
    projects,
    selectedProjectId,
    setSelectedProjectId: handleSelectProject,
    clientView,
    actions,
    intakeSession,
    refresh,
  };
}
