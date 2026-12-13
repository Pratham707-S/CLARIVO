"use client";

import { useState } from "react";
import { Check, Copy, Download, FileCode2, FileText, Lock, ShieldCheck } from "lucide-react";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { clarivoApi, type ExecutionPlanView } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";

interface HandoverExportPanelProps {
  projectId: string;
  plan: ExecutionPlanView | null;
}

export function HandoverExportPanel({ projectId, plan }: HandoverExportPanelProps) {
  const [format, setFormat] = useState<"markdown" | "json">("markdown");
  const [preview, setPreview] = useState<{ format: "markdown" | "json"; filename: string; body: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isExportable = Boolean(plan && plan.status === "APPROVED" && plan.current);

  async function handleFetchExport(targetFormat: "markdown" | "json", action: "preview" | "download" | "copy") {
    if (!plan || !isExportable) return;
    setLoading(true);
    setError(null);
    setFormat(targetFormat);
    try {
      const result = await clarivoApi.executionPlan.exportDocument(projectId, plan.id, targetFormat);
      setPreview({ format: targetFormat, filename: result.filename, body: result.body });
      if (action === "download") {
        const blob = new Blob([result.body], { type: result.contentType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = result.filename;
        link.click();
        URL.revokeObjectURL(url);
      } else if (action === "copy") {
        await navigator.clipboard.writeText(result.body);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      setError(
        err instanceof ClarivoApiError
          ? err.message
          : "Unable to export the execution handover document right now.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <GlassCard className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-[#4F46E5]">
            {isExportable ? <ShieldCheck className="h-5 w-5 text-emerald-600" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-bold text-[#0F172A]">Development Handover Export</h3>
              {plan ? (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isExportable ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {isExportable ? `Approved v${plan.version}` : `${plan.status.replaceAll("_", " ")} · Locked`}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#526080]">
              {!plan
                ? "Generate and approve an Execution Plan before exporting final development handover documents."
                : isExportable
                  ? "Export the official developer-approved execution plan, milestones, tasks, acceptance criteria, and requirement traceability."
                  : plan.status === "STALE" || !plan.current
                    ? "This version is stale or superseded. Generate and approve a revised execution plan before exporting a final handover."
                    : "Only a current, developer-approved execution plan can be exported as a final handover document."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isExportable || loading}
            onClick={() => void handleFetchExport("markdown", "preview")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-[#0F172A] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FileText className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Preview Markdown</span>
          </button>
          <button
            type="button"
            disabled={!isExportable || loading}
            onClick={() => void handleFetchExport("json", "preview")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-[#0F172A] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FileCode2 className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Preview JSON</span>
          </button>
          <button
            type="button"
            disabled={!isExportable || loading}
            onClick={() => void handleFetchExport(format, "copy")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-[#0F172A] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : `Copy ${format.toUpperCase()}`}</span>
          </button>
          <button
            type="button"
            disabled={!isExportable || loading}
            onClick={() => void handleFetchExport("markdown", "download")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-3.5 py-2 text-[12px] font-semibold text-white shadow-xs transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download .md</span>
          </button>
          <button
            type="button"
            disabled={!isExportable || loading}
            onClick={() => void handleFetchExport("json", "download")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-[12px] font-semibold text-[#4F46E5] transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download .json</span>
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-800">
          {error}
        </div>
      ) : null}

      {preview && isExportable ? (
        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-950/[0.03] p-4">
          <div className="mb-2 flex items-center justify-between text-[11.5px] font-semibold text-[#64748B]">
            <span>
              {preview.filename} ({preview.format.toUpperCase()})
            </span>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="cursor-pointer text-[#4F46E5] hover:underline"
            >
              Hide preview
            </button>
          </div>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-white p-3.5 font-mono text-[11.5px] leading-relaxed text-[#0F172A]">
            {preview.body}
          </pre>
        </div>
      ) : null}
    </GlassCard>
  );
}
