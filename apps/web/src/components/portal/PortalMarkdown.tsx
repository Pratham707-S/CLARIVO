"use client";

import type { ReactNode } from "react";

function sanitizeDisplayText(text: string): string {
  return text
    .replace(/\s*\(\s*(?:id\s*[:=]\s*)?`?cm[a-z0-9]{20,}`?\s*\)/gi, "")
    .replace(/\s*\[\s*(?:id\s*[:=]\s*)?`?cm[a-z0-9]{20,}`?\s*\]/gi, "")
    .replace(/\b(?:id|req(?:uirement)?Id|sourceMessageId)\s*[:=]\s*`?cm[a-z0-9]{20,}`?/gi, "")
    .replace(/`cm[a-z0-9]{20,}`/gi, "")
    .replace(/\bcm[a-z0-9]{22,}\b/g, "")
    .replace(/\s{2,}/g, " ");
}

function getSectionTone(headingText: string): string | null {
  const lower = headingText.toLowerCase();
  if (lower.includes("confirmed")) return "border-emerald-200 bg-emerald-50/80 text-emerald-800";
  if (lower.includes("pending") || lower.includes("clarif") || lower.includes("decision")) {
    return "border-amber-200 bg-amber-50/80 text-amber-800";
  }
  if (lower.includes("blocker") || lower.includes("conflict") || lower.includes("risk")) {
    return "border-rose-200 bg-rose-50/80 text-rose-800";
  }
  if (lower.includes("recommend") || lower.includes("suggest")) {
    return "border-indigo-200 bg-indigo-50/80 text-indigo-800";
  }
  if (lower.includes("next action") || lower.includes("next step")) {
    return "border-blue-200 bg-blue-50/80 text-blue-800";
  }
  if (lower.includes("evidence") || lower.includes("source")) {
    return "border-slate-200 bg-slate-100/80 text-slate-700";
  }
  return null;
}

function renderInline(text: string): ReactNode[] {
  const cleaned = sanitizeDisplayText(text);
  const parts = cleaned.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-900/8 px-1.5 py-0.5 font-mono text-[12.5px] text-[#0F172A]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0F172A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

export function PortalMarkdown({ content }: { content: string }) {
  const blocks: ReactNode[] = [];
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre
          key={`code-${i}`}
          className="my-2 overflow-x-auto rounded-[10px] border border-[#E2E8F0] bg-[#0F172A] p-3 font-mono text-[12px] text-slate-100"
        >
          {lang ? <span className="mb-1 block text-[10px] text-slate-400 uppercase">{lang}</span> : null}
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    // Markdown table
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1] ?? "")) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((cell) => cell.trim());
      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").includes("|")) {
        rows.push(parseRow(lines[i] ?? ""));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-[10px] border border-[#E2E8F0] bg-white/80">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-1.5 font-semibold text-[#0F172A]">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]/70">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-1.5 text-[#334155]">
                      {renderInline(r[cIdx] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1]!.length;
      const text = sanitizeDisplayText(headingMatch[2]!);
      const sectionTone = getSectionTone(text);
      blocks.push(
        sectionTone ? (
          <div key={`h-${i}`} className="mt-2.5 first:mt-0">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${sectionTone}`}
            >
              {text}
            </span>
          </div>
        ) : (
          <p
            key={`h-${i}`}
            className={
              level === 1
                ? "mt-2 text-[16px] font-bold text-[#0F172A]"
                : level === 2
                  ? "mt-2 text-[15px] font-bold text-[#0F172A]"
                  : "mt-1.5 text-[14px] font-semibold text-[#0F172A]"
            }
          >
            {renderInline(text)}
          </p>
        ),
      );
      i += 1;
      continue;
    }

    // Standalone structured label line e.g. **Confirmed Requirements:**
    const boldLabelMatch = /^\*\*([^*:]{3,40}):?\*\*:?\s*$/.exec(line.trim());
    if (boldLabelMatch) {
      const labelText = sanitizeDisplayText(boldLabelMatch[1]!);
      const sectionTone = getSectionTone(labelText);
      if (sectionTone) {
        blocks.push(
          <div key={`lbl-${i}`} className="mt-2.5 first:mt-0">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${sectionTone}`}
            >
              {labelText}
            </span>
          </div>,
        );
        i += 1;
        continue;
      }
    }

    // Bullet list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*[-*]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 list-disc space-y-1 pl-5 text-[14px] leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-1.5 list-decimal space-y-1 pl-5 text-[14px] leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-1 text-[14px] leading-relaxed break-words whitespace-pre-wrap">
        {renderInline(line)}
      </p>,
    );
    i += 1;
  }

  return <div className="min-w-0 space-y-1">{blocks}</div>;
}
