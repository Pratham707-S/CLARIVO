export const projectRoles = ["owner", "collaborator", "client"] as const;
export type ProjectRole = (typeof projectRoles)[number];

export function canEditProject(role: ProjectRole): boolean {
  return role === "owner" || role === "collaborator";
}
