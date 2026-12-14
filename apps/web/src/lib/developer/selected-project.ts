const STORAGE_KEY = "clarivo.dev.selectedProjectId";

export function getStoredDeveloperProjectId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const sessionVal = window.sessionStorage.getItem(STORAGE_KEY);
    if (sessionVal && sessionVal.trim()) return sessionVal;
    const localVal = window.localStorage.getItem(STORAGE_KEY);
    return localVal && localVal.trim() ? localVal : null;
  } catch {
    return null;
  }
}

export function setStoredDeveloperProjectId(projectId: string | null | undefined): void {
  if (typeof window === "undefined") return;
  try {
    if (projectId && projectId.trim()) {
      window.sessionStorage.setItem(STORAGE_KEY, projectId);
      window.localStorage.setItem(STORAGE_KEY, projectId);
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function pickPreferredDeveloperProjectId<T extends { id: string; origin?: "CLIENT" | "DEVELOPER" }>(
  projects: T[],
  options?: { urlProjectId?: string | null; currentProjectId?: string | null },
): string | null {
  const { urlProjectId, currentProjectId } = options ?? {};
  const stored = getStoredDeveloperProjectId();
  const has = (id: string | null | undefined): id is string =>
    Boolean(id && projects.some((project) => project.id === id));

  if (has(urlProjectId)) return urlProjectId;
  if (has(currentProjectId)) return currentProjectId;
  if (has(stored)) return stored;

  const clientProjects = projects.filter((project) => project.origin === "CLIENT");
  if (clientProjects.length > 0) {
    return clientProjects[clientProjects.length - 1]?.id ?? null;
  }
  return projects[0]?.id ?? null;
}
