import { buildProjectBriefPdf, type BriefPdfInput } from "@clarivo/contracts";

function triggerPdfDownload(bytes: Uint8Array, filename: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Downloads the immutable snapshot PDF from the authorized backend export endpoint
 * (never mutating or bypassing server authorization).
 */
export async function downloadSnapshotBriefPdf(params: {
  projectId: string;
  snapshotId: string;
  snapshotVersion: number;
  projectName: string;
  publicSession?: { sessionId: string; sessionToken: string } | null;
}): Promise<void> {
  const { projectId, snapshotId, snapshotVersion, projectName, publicSession } = params;
  const endpoint = publicSession?.sessionToken
    ? `/api/v1/public/intake/sessions/${encodeURIComponent(publicSession.sessionId)}/brief-snapshots/${encodeURIComponent(snapshotId)}/export?format=pdf`
    : `/api/v1/projects/${encodeURIComponent(projectId)}/brief-snapshots/${encodeURIComponent(snapshotId)}/export?format=pdf`;

  const response = await fetch(endpoint, {
    method: "GET",
    credentials: "include",
    ...(publicSession?.sessionToken
      ? { headers: { "X-Clarivo-Intake-Session": publicSession.sessionToken } }
      : {}),
  });
  if (!response.ok) {
    throw new Error(`Unable to download brief PDF (HTTP ${response.status}).`);
  }
  const buffer = new Uint8Array(await response.arrayBuffer());
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "clarivo-project";
  triggerPdfDownload(buffer, `${slug}-brief-v${snapshotVersion}.pdf`);
}

/**
 * Generates and downloads a clearly labeled Working Draft PDF when no shared snapshot exists yet.
 */
export function downloadWorkingDraftBriefPdf(input: Omit<BriefPdfInput, "documentStage">): void {
  const bytes = buildProjectBriefPdf({
    ...input,
    documentStage: "WORKING_DRAFT",
  });
  const slug = input.projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "clarivo-project";
  triggerPdfDownload(bytes, `${slug}-working-draft.pdf`);
}
