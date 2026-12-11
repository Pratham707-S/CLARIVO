import type { InterviewStatus } from "@/lib/api/client-portal";

/** A private project can be connected at any discovery stage once its ID exists. */
export function shouldShowDeveloperConnection(input: {
  projectId?: string | null | undefined;
  interviewStatus?: InterviewStatus | null | undefined;
}): boolean {
  return Boolean(input.projectId?.trim());
}
