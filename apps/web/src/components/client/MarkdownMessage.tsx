"use client";

import { useEffect, useState, type ReactNode } from "react";

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0f172a]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className="rounded-md bg-[#f3efff] px-1.5 py-0.5 font-mono text-[12.5px] text-[#5b21b6]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export interface MarkdownMessageProps {
  content: string;
  stream?: boolean;
}

/**
 * ChatGPT-inspired Markdown renderer supporting headings, lists, tables,
 * fenced code blocks, bold, italic, and inline code.
 */
export function MarkdownMessage({ content, stream = false }: MarkdownMessageProps) {
  const [visibleLength, setVisibleLength] = useState(stream ? 0 : content.length);

  useEffect(() => {
    if (!stream) {
      setVisibleLength(content.length);
      return;
    }
    setVisibleLength(0);
    let current = 0;
    const step = Math.max(4, Math.ceil(content.length / 40));
    const timer = window.setInterval(() => {
      current = Math.min(content.length, current + step);
      setVisibleLength(current);
      if (current >= content.length) {
        window.clearInterval(timer);
      }
    }, 16);
    return () => window.clearInterval(timer);
  }, [content, stream]);

  const displayed = visibleLength < content.length ? content.slice(0, visibleLength) : content;
  const lines = displayed.split("\n");
  const blocks: ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i++;
      }
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-2 overflow-hidden rounded-xl border border-slate-200/80 bg-[#0f172a] text-slate-100"
        >
          {lang ? (
            <div className="border-b border-slate-800 px-3.5 py-1.5 font-mono text-[11px] text-slate-400 uppercase">
              {lang}
            </div>
          ) : null}
          <pre className="overflow-x-auto p-3.5 font-mono text-[12.5px] leading-relaxed">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>,
      );
      i++;
      continue;
    }

    // Markdown table
    if (
      trimmed.startsWith("|") &&
      trimmed.endsWith("|") &&
      i + 1 < lines.length &&
      (lines[i + 1] ?? "").trim().startsWith("|")
    ) {
      const tableLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        tableLines.push((lines[i] ?? "").trim());
        i++;
      }
      const parseRow = (row: string) =>
        row
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim());
      const header = parseRow(tableLines[0] ?? "");
      const bodyRows = tableLines.slice(2).map(parseRow);

      blocks.push(
        <div key={`table-${i}`} className="my-2 overflow-x-auto rounded-xl border border-slate-200/80 bg-white/80">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-200/80 bg-[#f8f7ff]">
                {header.map((cell, cIdx) => (
                  <th key={cIdx} className="px-3.5 py-2 font-semibold text-[#0f172a]">
                    {renderInlineMarkdown(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-slate-100 last:border-0">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2 text-[#334155]">
                      {renderInlineMarkdown(cell)}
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
    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h4 key={`h3-${i}`} className="pt-2 text-[14.5px] font-bold text-[#0f172a]">
          {renderInlineMarkdown(trimmed.slice(4))}
        </h4>,
      );
      i++;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h3 key={`h2-${i}`} className="pt-2 text-[16px] font-bold text-[#0f172a]">
          {renderInlineMarkdown(trimmed.slice(3))}
        </h3>,
      );
      i++;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      blocks.push(
        <h2 key={`h1-${i}`} className="pt-2 text-[17.5px] font-extrabold text-[#0f172a]">
          {renderInlineMarkdown(trimmed.slice(2))}
        </h2>,
      );
      i++;
      continue;
    }

    // Bullet list
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      blocks.push(
        <div key={`ul-${i}`} className="flex items-start gap-2.5 pl-1">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED]" />
          <span className="leading-relaxed">{renderInlineMarkdown(trimmed.slice(2))}</span>
        </div>,
      );
      i++;
      continue;
    }

    // Numbered list
    if (/^\d+\.\s/.test(trimmed)) {
      const match = trimmed.match(/^(\d+\.)\s(.*)$/);
      if (match) {
        blocks.push(
          <div key={`ol-${i}`} className="flex items-start gap-2 pl-1">
            <span className="font-semibold text-[#7C3AED]">{match[1]}</span>
            <span className="leading-relaxed">{renderInlineMarkdown(match[2] ?? "")}</span>
          </div>,
        );
        i++;
        continue;
      }
    }

    if (!trimmed) {
      blocks.push(<div key={`sp-${i}`} className="h-1.5" />);
      i++;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed">
        {renderInlineMarkdown(line)}
      </p>,
    );
    i++;
  }

  return <div className="space-y-1.5 text-[14.5px] text-[#1e293b]">{blocks}</div>;
}
