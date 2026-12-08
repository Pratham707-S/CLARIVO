import type { ProjectSummary } from "@/lib/api/endpoints";

export function selectClientProject(
  projects: ProjectSummary[],
  requestedProjectId: string | null,
): ProjectSummary | undefined {
  return (
    projects.find((project) => project.id === requestedProjectId && project.role === "CLIENT") ??
    projects.find((project) => project.role === "CLIENT") ??
    projects.find((project) => project.id === requestedProjectId) ??
    projects[0]
  );
}

export function requestedClientProjectId(href: string): string | null {
  try {
    return new URL(href, "http://localhost").searchParams.get("projectId");
  } catch {
    return null;
  }
}
