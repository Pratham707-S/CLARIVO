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

type PdfFont = "F1" | "F2";
type PdfLine = {
  kind: "text" | "section" | "title" | "subtitle" | "spacer";
  text: string;
  font?: PdfFont;
  size?: number;
};

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const LEFT = 54;
const RIGHT = 558;
const BODY_WIDTH = RIGHT - LEFT;

function sanitizeAscii(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/₹/g, "INR ")
    .replace(/\u2022/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdfText(text: string): string {
  return sanitizeAscii(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizeAscii(text);
  if (!clean) return [];
  const lines: string[] = [];
  let current = "";
  for (const word of clean.split(" ")) {
    if (word.length > maxChars) {
      if (current) lines.push(current);
      for (let offset = 0; offset < word.length; offset += maxChars) lines.push(word.slice(offset, offset + maxChars));
      current = "";
    } else if (!current) current = word;
    else if (current.length + word.length + 1 <= maxChars) current += ` ${word}`;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function stageLabel(stage: BriefDocumentStage): string {
  if (stage === "FINAL_APPROVED") return "FINALIZED - BOTH PARTIES APPROVED";
  if (stage === "SHARED_REVIEW") return "SHARED REVIEW COPY - NOT FINALIZED";
  return "WORKING DRAFT - NOT APPROVED";
}

function statusLabel(value?: string | null): string {
  if (!value) return "Not recorded";
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatTs(value?: string | Date | null): string {
  if (!value) return "Not recorded";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function textOp(text: string, font: PdfFont, size: number, x: number, y: number, color = "0.12 0.16 0.28"): string {
  return `BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm (${escapePdfText(text)}) Tj ET`;
}

function rectOp(x: number, y: number, width: number, height: number, color: string): string {
  return `${color} rg ${x} ${y} ${width} ${height} re f`;
}

function labelLines(lines: PdfLine[], title: string, values: string[] | undefined, fallback: string): void {
  lines.push({ kind: "section", text: title });
  for (const value of values?.filter((item) => item.trim()) ?? []) lines.push({ kind: "text", text: `- ${value}` });
  if (!values?.some((item) => item.trim())) lines.push({ kind: "text", text: fallback });
  lines.push({ kind: "spacer", text: "" });
}

function buildDocumentLines(input: BriefPdfInput): { body: PdfLine[]; appendix: PdfLine[] } {
  const body: PdfLine[] = [
    { kind: "title", text: sanitizeAscii(input.projectName) || "CLARIVO Project" },
    { kind: "subtitle", text: stageLabel(input.documentStage) },
    { kind: "text", text: `Generated ${input.generatedAt ?? formatTs(new Date())}` },
    { kind: "spacer", text: "" },
    { kind: "section", text: "1. Project objectives" },
    { kind: "text", text: input.objective?.trim() || "Not recorded in the approved project evidence." },
    { kind: "section", text: "2. Project overview" },
    { kind: "text", text: input.summary?.trim() || "No separate project summary has been recorded." },
    { kind: "text", text: `Budget: ${input.budget?.trim() || "Not decided"}` },
    { kind: "text", text: `Target timeline: ${input.timeline?.trim() || "Not decided"}` },
    {
      kind: "text",
      text: `Intended users: ${input.targetUsers?.length ? input.targetUsers.join(", ") : "Not recorded"}`,
    },
    { kind: "spacer", text: "" },
    { kind: "section", text: "3. Requirements and review status" },
  ];

  const requirements = input.requirements ?? [];
  if (!requirements.length) body.push({ kind: "text", text: "No structured requirements are recorded." });
  for (const [index, requirement] of requirements.entries()) {
    const status = [
      statusLabel(requirement.classification),
      statusLabel(requirement.approvalStatus),
      requirement.version ? `Version ${requirement.version}` : null,
    ]
      .filter(Boolean)
      .join(" | ");
    body.push({ kind: "text", text: `${index + 1}. ${requirement.description}${status ? ` (${status})` : ""}` });
  }
  body.push({ kind: "spacer", text: "" });

  labelLines(body, "4. Included scope", input.includedScope, "No included scope has been recorded.");
  labelLines(body, "5. Exclusions", input.excludedScope, "No exclusions have been recorded.");
  labelLines(body, "6. Deferred scope", input.futureScope, "No deferred scope has been recorded.");
  labelLines(body, "7. Deliverables", input.deliverables, "No deliverables have been recorded.");
  labelLines(body, "8. Constraints", input.constraints, "No constraints have been recorded.");
  labelLines(
    body,
    "9. Client responsibilities",
    input.clientResponsibilities,
    "No client responsibilities have been recorded.",
  );
  labelLines(
    body,
    "10. Developer responsibilities",
    input.developerResponsibilities,
    "No developer responsibilities have been recorded.",
  );
  labelLines(body, "11. Acceptance criteria", input.acceptanceCriteria, "No acceptance criteria have been recorded.");
  body.push({ kind: "section", text: "12. Agreement status" });
  body.push({ kind: "text", text: `Agreement: ${statusLabel(input.agreementStatus)}` });
  body.push({ kind: "text", text: `Developer approval: ${statusLabel(input.developerApprovalStatus)}` });
  body.push({ kind: "text", text: `Client approval: ${statusLabel(input.clientApprovalStatus)}` });
  for (const decision of input.decisions ?? []) {
    body.push({
      kind: "text",
      text: `${statusLabel(decision.party)}: ${statusLabel(decision.decision)} - ${formatTs(decision.createdAt)}${decision.reason ? ` - ${decision.reason}` : ""}`,
    });
  }

  const appendix: PdfLine[] = [
    { kind: "title", text: "Technical verification appendix" },
    { kind: "subtitle", text: "Snapshot identity and integrity metadata" },
    { kind: "section", text: "Document snapshot" },
    { kind: "text", text: `Project: ${sanitizeAscii(input.projectName) || "CLARIVO Project"}` },
    {
      kind: "text",
      text: `Snapshot version: ${input.snapshotVersion == null ? "Not shared" : `v${input.snapshotVersion}`}`,
    },
    { kind: "text", text: `Document classification: ${stageLabel(input.documentStage)}` },
    { kind: "text", text: `Generated: ${input.generatedAt ?? formatTs(new Date())}` },
    { kind: "section", text: "SHA-256 content hash" },
    { kind: "text", text: input.verificationHash || "No snapshot hash is available for this working document." },
    { kind: "text", text: "The hash identifies the immutable snapshot content used to generate this document." },
  ];
  return { body, appendix };
}

function paginate(lines: PdfLine[], firstPage: boolean): string[][] {
  const pages: string[][] = [];
  let operations: string[] = [];
  let y = firstPage ? 638 : 706;
  const bottom = 64;
  const pageStart = () => (firstPage && pages.length === 0 ? 638 : 706);
  const startPage = () => {
    operations = [];
    y = pageStart();
  };
  const textHeight = (line: PdfLine) => wrapText(line.text, line.kind === "title" ? 45 : 88).length * 13 + 13;
  const ensurePage = (height: number) => {
    if (y - height < bottom && operations.length > 0) {
      pages.push(operations);
      startPage();
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (line.kind === "spacer") {
      y -= 11;
      continue;
    }

    if (line.kind === "section") {
      const nextContent = lines.slice(index + 1).find((candidate) => candidate.kind !== "spacer");
      const nextHeight = nextContent ? textHeight(nextContent) : 0;
      const availablePageHeight = pageStart() - bottom;
      const keepTogetherHeight = 27 + Math.min(nextHeight, availablePageHeight - 27);
      ensurePage(keepTogetherHeight);
    } else if (line.kind === "text") {
      const wrapped = wrapText(line.text, 88);
      const blockHeight = wrapped.length * 13 + 13;
      const availablePageHeight = pageStart() - bottom;
      ensurePage(Math.min(blockHeight, availablePageHeight));
    } else {
      ensurePage(line.kind === "title" ? 27 : 19);
    }

    if (line.kind === "title") {
      operations.push(textOp(line.text, "F2", 21, LEFT, y, "0.10 0.13 0.28"));
      y -= 27;
    } else if (line.kind === "subtitle") {
      operations.push(textOp(line.text, "F2", 9, LEFT, y, "0.31 0.27 0.72"));
      y -= 19;
    } else if (line.kind === "section") {
      operations.push(rectOp(LEFT - 4, y - 5, BODY_WIDTH + 8, 20, "0.93 0.94 1"));
      operations.push(rectOp(LEFT - 4, y - 5, 3, 20, "0.43 0.36 0.92"));
      operations.push(textOp(line.text, "F2", 10, LEFT + 5, y + 1, "0.16 0.19 0.34"));
      y -= 27;
    } else {
      const wrapped = wrapText(line.text, 88);
      const lineCapacity = Math.max(1, Math.floor((y - bottom - 13) / 13));
      for (let offset = 0; offset < wrapped.length; offset += lineCapacity) {
        const chunk = wrapped.slice(offset, offset + lineCapacity);
        for (const wrappedLine of chunk) {
          operations.push(
            textOp(wrappedLine, "F1", 9, LEFT + (line.text.startsWith("- ") ? 7 : 0), y, "0.20 0.24 0.36"),
          );
          y -= 13;
        }
        if (offset + lineCapacity < wrapped.length) {
          y -= 13;
          pages.push(operations);
          startPage();
        }
      }
      y -= 13;
    }
  }
  if (operations.length || pages.length === 0) pages.push(operations);
  return pages;
}

/** Builds a branded, paginated brief PDF without inventing missing facts. */
export function buildProjectBriefPdf(input: BriefPdfInput): Uint8Array {
  const { body, appendix } = buildDocumentLines(input);
  const pageOps = [...paginate(body, true), ...paginate(appendix, false)];
  const totalPages = pageOps.length;
  const pages = pageOps.map((ops, index) => {
    const header = [
      rectOp(0, PAGE_HEIGHT - 46, PAGE_WIDTH, 46, "0.94 0.94 1"),
      rectOp(0, PAGE_HEIGHT - 46, 7, 46, "0.38 0.43 0.93"),
      textOp("CLARIVO", "F2", 11, LEFT, PAGE_HEIGHT - 28, "0.22 0.20 0.57"),
      textOp("PROJECT BRIEF", "F1", 8, RIGHT - 84, PAGE_HEIGHT - 28, "0.35 0.38 0.52"),
      rectOp(LEFT, 47, BODY_WIDTH, 0.6, "0.83 0.85 0.93"),
      textOp(
        "Project brief | Verify approval status before relying on this scope",
        "F1",
        7,
        LEFT,
        33,
        "0.42 0.45 0.56",
      ),
      textOp(`Page ${index + 1} of ${totalPages}`, "F1", 7, RIGHT - 55, 33, "0.42 0.45 0.56"),
    ];
    if (index === 0) {
      header.push(
        rectOp(
          LEFT,
          PAGE_HEIGHT - 115,
          BODY_WIDTH,
          35,
          input.documentStage === "FINAL_APPROVED" ? "0.89 0.97 0.93" : "0.94 0.93 1",
        ),
      );
      header.push(
        textOp(
          stageLabel(input.documentStage),
          "F2",
          9,
          LEFT + 12,
          PAGE_HEIGHT - 101,
          input.documentStage === "FINAL_APPROVED" ? "0.08 0.44 0.28" : "0.31 0.27 0.72",
        ),
      );
    }
    return [...header, ...ops].join("\n");
  });

  const objects: string[] = [];
  const pageCount = pages.length;
  const pageObjNums: number[] = [];
  const contentObjNums: number[] = [];
  let nextObj = 5;
  for (let index = 0; index < pageCount; index += 1) {
    pageObjNums.push(nextObj++);
    contentObjNums.push(nextObj++);
  }
  objects[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((number) => `${number} 0 R`).join(" ")}] /Count ${pageCount} >>\nendobj\n`;
  objects[3] = "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";
  objects[4] = "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n";
  for (let index = 0; index < pageCount; index += 1) {
    const pageObject = pageObjNums[index]!;
    const contentObject = contentObjNums[index]!;
    const stream = pages[index]!;
    objects[pageObject] =
      `${pageObject} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObject} 0 R >>\nendobj\n`;
    objects[contentObject] =
      `${contentObject} 0 obj\n<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}\nendstream\nendobj\n`;
  }
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = new TextEncoder().encode(pdf).length;
    pdf += objects[index]!;
  }
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let index = 1; index < objects.length; index += 1)
    pdf += `${String(offsets[index]!).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
