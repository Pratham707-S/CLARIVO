const STORAGE_KEY = "clarivo.dev.selectedProjectId";

export function getStoredDeveloperProjectId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.sessionStorage.getItem(STORAGE_KEY);
    return val && val.trim() ? val : null;
  } catch {
    return null;
  }
}

export function setStoredDeveloperProjectId(projectId: string | null | undefined): void {
  if (typeof window === "undefined") return;
  try {
    if (projectId && projectId.trim()) {
      window.sessionStorage.setItem(STORAGE_KEY, projectId);
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
