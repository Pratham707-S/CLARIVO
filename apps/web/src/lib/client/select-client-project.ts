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
