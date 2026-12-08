export type BriefDocumentStage = "FINAL_APPROVED" | "SHARED_REVIEW" | "WORKING_DRAFT";

export interface BriefPdfRequirement {
  description: string;
  classification?: string;
  approvalStatus?: string;
  version?: number;
}

export interface BriefPdfDecision {
  party: string;
  decision: string;
  createdAt?: string | Date | null;
  reason?: string | null;
}

export interface BriefPdfInput {
  documentStage: BriefDocumentStage;
  projectName: string;
  summary?: string | null;
  objective?: string | null;
  targetUsers?: string[];
  requirements?: BriefPdfRequirement[];
  includedScope?: string[];
  excludedScope?: string[];
  futureScope?: string[];
  deliverables?: string[];
  budget?: string | null;
  timeline?: string | null;
  constraints?: string[];
  clientResponsibilities?: string[];
  developerResponsibilities?: string[];
  acceptanceCriteria?: string[];
  snapshotVersion?: number | null;
  verificationHash?: string | null;
  agreementStatus?: string | null;
  developerApprovalStatus?: string | null;
  clientApprovalStatus?: string | null;
  decisions?: BriefPdfDecision[];
  generatedAt?: string;
}

interface PdfLine {
  text: string;
  font: "F1" | "F2"; // F1 = Helvetica, F2 = Helvetica-Bold
  size: number;
  spacingAfter: number;
}

function sanitizeAscii(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/₹/g, "INR ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdfText(text: string): string {
  return sanitizeAscii(text)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizeAscii(text);
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function stageLabel(stage: BriefDocumentStage): string {
  if (stage === "FINAL_APPROVED") return "FINAL APPROVED PROJECT BRIEF";
  if (stage === "SHARED_REVIEW") return "SHARED REVIEW COPY (PENDING APPROVAL)";
  return "WORKING DRAFT BRIEF (UNAPPROVED)";
}

function formatTs(value?: string | Date | null): string {
  if (!value) return "Not recorded";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

/**
 * Generates a valid, multi-page %PDF-1.4 binary document from an immutable brief snapshot
 * (or draft brief when no snapshot exists), without inventing missing facts.
 */
export function buildProjectBriefPdf(input: BriefPdfInput): Uint8Array {
  const lines: PdfLine[] = [];
  const pushHeading = (title: string) => {
    lines.push({ text: title, font: "F2", size: 12, spacingAfter: 6 });
  };
  const pushBody = (text: string, indent = "") => {
    const wrapped = wrapText(text, indent ? 84 : 90);
    if (wrapped.length === 0) return;
    wrapped.forEach((line, idx) => {
      lines.push({
        text: `${indent}${line}`,
        font: "F1",
        size: 10,
        spacingAfter: idx === wrapped.length - 1 ? 5 : 2,
      });
    });
  };
  const pushListSection = (title: string, items?: string[], fallback = "Not decided yet.") => {
    pushHeading(title);
    if (!items || items.length === 0) {
      pushBody(fallback);
    } else {
      for (const item of items) {
        pushBody(`- ${item}`);
      }
    }
    lines.push({ text: "", font: "F1", size: 6, spacingAfter: 4 });
  };

  // Document Header
  lines.push({ text: stageLabel(input.documentStage), font: "F2", size: 10, spacingAfter: 4 });
  lines.push({ text: `CLARIVO Project Brief: ${input.projectName}`, font: "F2", size: 16, spacingAfter: 6 });
  lines.push({
    text: `Generated: ${input.generatedAt ?? formatTs(new Date())}`,
    font: "F1",
    size: 9,
    spacingAfter: 12,
  });

  // Snapshot & Agreement Verification Block
  pushHeading("Agreement & Verification Status");
  pushBody(`Document Classification: ${stageLabel(input.documentStage)}`);
  pushBody(`Snapshot Version: ${input.snapshotVersion != null ? `v${input.snapshotVersion}` : "Not shared yet (Draft)"}`);
  pushBody(`Verification Hash (SHA-256): ${input.verificationHash || "Not generated yet"}`);
  pushBody(`Agreement Status: ${input.agreementStatus || "DRAFT"}`);
  pushBody(`Developer Approval: ${input.developerApprovalStatus || "PENDING"}`);
  pushBody(`Client Approval: ${input.clientApprovalStatus || "PENDING"}`);
  if (input.decisions && input.decisions.length > 0) {
    for (const d of input.decisions) {
      pushBody(
        `Decision Record: ${d.party} -> ${d.decision} (${formatTs(d.createdAt)})${d.reason ? ` - Note: ${d.reason}` : ""}`,
      );
    }
  }
  lines.push({ text: "", font: "F1", size: 6, spacingAfter: 4 });

  // Core Project Details
  pushHeading("Project Summary & Objectives");
  pushBody(`Summary: ${input.summary?.trim() || input.objective?.trim() || "Not decided yet."}`);
  pushBody(`Objective: ${input.objective?.trim() || "Not decided yet."}`);
  pushBody(`Budget: ${input.budget?.trim() || "Not decided yet."}`);
  pushBody(`Timeline: ${input.timeline?.trim() || "Not decided yet."}`);
  pushBody(
    `Intended Users: ${input.targetUsers && input.targetUsers.length > 0 ? input.targetUsers.join(", ") : "Not decided yet."}`,
  );
  lines.push({ text: "", font: "F1", size: 6, spacingAfter: 4 });

  // Reviewed Requirements
  pushHeading("Reviewed Project Requirements");
  const reqs = input.requirements ?? [];
  if (reqs.length === 0) {
    pushBody("Not decided yet.");
  } else {
    for (const req of reqs) {
      const meta = [req.classification, req.approvalStatus, req.version ? `v${req.version}` : null]
        .filter(Boolean)
        .join(" / ");
      pushBody(`- ${req.description}${meta ? ` [${meta}]` : ""}`);
    }
  }
  lines.push({ text: "", font: "F1", size: 6, spacingAfter: 4 });

  pushListSection("Included Scope", input.includedScope);
  pushListSection("Excluded Scope", input.excludedScope, "None recorded.");
  pushListSection("Future Phase / Deferred Scope", input.futureScope, "None recorded.");
  pushListSection("Expected Deliverables", input.deliverables);
  pushListSection("Constraints & Non-Functional Requirements", input.constraints, "None recorded.");
  pushListSection("Client Responsibilities", input.clientResponsibilities);
  pushListSection("Developer Responsibilities", input.developerResponsibilities);
  pushListSection("Acceptance Criteria", input.acceptanceCriteria);

  // Paginate lines onto Letter pages (612 x 792)
  const pageHeight = 792;
  const topY = 748;
  const bottomY = 52;
  const leftX = 48;

  const pages: string[] = [];
  let currentOps: string[] = [];
  let y = topY;

  for (const line of lines) {
    const stepHeight = line.size + line.spacingAfter;
    if (y - stepHeight < bottomY && currentOps.length > 0) {
      pages.push(currentOps.join("\n"));
      currentOps = [];
      y = topY;
    }
    if (line.text) {
      currentOps.push(`BT /${line.font} ${line.size} Tf 1 0 0 1 ${leftX} ${y} Tm (${escapePdfText(line.text)}) Tj ET`);
    }
    y -= stepHeight;
  }
  if (currentOps.length > 0 || pages.length === 0) {
    pages.push(currentOps.join("\n"));
  }

  // Assemble PDF objects
  const objects: string[] = [];
  const pageCount = pages.length;
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Helvetica, Obj 4: Helvetica-Bold
  const pageObjNums: number[] = [];
  const contentObjNums: number[] = [];
  let nextObj = 5;
  for (let i = 0; i < pageCount; i += 1) {
    pageObjNums.push(nextObj++);
    contentObjNums.push(nextObj++);
  }

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageCount} >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;
  objects[4] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`;

  for (let i = 0; i < pageCount; i += 1) {
    const pObj = pageObjNums[i]!;
    const cObj = contentObjNums[i]!;
    const stream = pages[i]!;
    objects[pObj] =
      `${pObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cObj} 0 R >>\nendobj\n`;
    objects[cObj] = `${cObj} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
  }

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let idx = 1; idx < objects.length; idx += 1) {
    offsets[idx] = pdf.length;
    pdf += objects[idx]!;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += "0000000000 65535 f \n";
  for (let idx = 1; idx < objects.length; idx += 1) {
    pdf += `${String(offsets[idx]!).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}
