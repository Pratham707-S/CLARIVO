"use client";

import { useCallback, useEffect, useState } from "react";
import { clarivoApi, type AuthUser, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { projectPortalApi } from "@/lib/api/portal-endpoints";
import type { ClientActionItem, ClientViewResponse } from "@/lib/api/client-portal";
import { loadStoredIntakeSession, type StoredIntakeSession } from "@/lib/client/intake-session-store";
import { getDemoClientView, getDemoIntake, demoActions, demoProject, demoUser, isDemoModeActive } from "@/lib/demo/data";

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

export function useClientPortalData(): ClientPortalState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [clientView, setClientView] = useState<ClientViewResponse | null>(null);
  const [actions, setActions] = useState<ClientActionItem[]>([]);
  const [intakeSession, setIntakeSession] = useState<StoredIntakeSession | null>(null);

  const loadData = useCallback(async (preferredProjectId?: string | null) => {
    setLoading(true);
    setError(null);
    if (isDemoModeActive()) {
      setUser(demoUser);
      setProjects([demoProject]);
      setSelectedProjectId(preferredProjectId ?? demoProject.id);
      setClientView(getDemoClientView());
      setActions(demoActions);
      setIntakeSession(getDemoIntake());
      setLoading(false);
      return;
    }
    const stored = loadStoredIntakeSession();
    setIntakeSession(stored);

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
      const listRes = await clarivoApi.projects.list();
      const clientProjects = listRes.projects.filter((p) => p.role === "CLIENT" || !p.role);
      const allProjects = clientProjects.length > 0 ? clientProjects : listRes.projects;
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
    } catch {
      setProjects([]);
      setClientView(null);
      setActions([]);
      setError("We couldn't load your project information. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(null);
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
