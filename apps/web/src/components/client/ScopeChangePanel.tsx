"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, RefreshCw, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";
import { GlassCard } from "@/components/dashboard/glass-primitives";

type ScopeChange = Awaited<ReturnType<typeof clarivoApi.scopeChanges.list>>["requests"][number];
type RequirementOption = { id: string; description: string };

export function ScopeChangePanel({
  projectId,
  role,
  requirements = [],
}: {
  projectId: string;
  role: "CLIENT" | "DEVELOPER";
  requirements?: RequirementOption[];
}) {
  const [items, setItems] = useState<ScopeChange[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [requestedChange, setRequestedChange] = useState("");
  const [explanation, setExplanation] = useState("");
  const [affectedRequirementId, setAffectedRequirementId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const retryKey = useRef<string | null>(null);
  const loadSequence = useRef(0);

  const load = useCallback(
    async (background = false) => {
      const sequence = ++loadSequence.current;
      if (!background) setLoading(true);
      try {
        const result = await clarivoApi.scopeChanges.list(projectId);
        if (sequence === loadSequence.current) {
          setItems(result.requests);
          setError(null);
        }
      } catch {
        if (sequence === loadSequence.current) setError("Scope changes could not be loaded. Please retry.");
      } finally {
        if (sequence === loadSequence.current) setLoading(false);
      }
    },
    [projectId],
  );

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(true), 15000);
    return () => {
      window.clearInterval(interval);
      loadSequence.current += 1;
    };
  }, [load]);

  async function submit() {
    const change = requestedChange.trim();
    if (change.length < 10 || busyId) return;
    retryKey.current ??= createIdempotencyKey("scope-change");
    setBusyId("create");
    setError(null);
    setNotice(null);
    try {
      await clarivoApi.scopeChanges.create(
        projectId,
        {
          requestedChange: change,
          ...(explanation.trim() ? { explanation: explanation.trim() } : {}),
          ...(affectedRequirementId ? { affectedRequirementId } : {}),
        },
        retryKey.current,
      );
      retryKey.current = null;
      setRequestedChange("");
      setExplanation("");
      setAffectedRequirementId("");
      setNotice("Your proposed change has been sent to the developer for review.");
      await load(true);
    } catch {
      setError("We couldn’t send this change request. Your text is still here; retry safely.");
    } finally {
      setBusyId(null);
    }
  }

  async function review(item: ScopeChange, decision: "ACCEPTED" | "REJECTED") {
    if (busyId) return;
    setBusyId(item.id);
    setError(null);
    try {
      await clarivoApi.scopeChanges.review(projectId, item.id, decision);
      setNotice(
        decision === "ACCEPTED"
          ? item.affectedRequirement
            ? "The change was accepted and recorded as a new requirement revision."
            : "The change was accepted. No existing requirement was linked, so review Requirements before treating it as structured scope."
          : "The change request was declined.",
      );
      await load(true);
    } catch {
      setError("This request could not be reviewed. Refresh the list and try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <GlassCard strong className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#10152E]">Scope changes</h2>
          <p className="mt-1 text-sm text-[#526080]">
            {role === "CLIENT"
              ? "Propose a change for your developer to review. Existing agreed scope stays unchanged until accepted."
              : "Review client proposals. Accepted changes are recorded against their original client evidence."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Refresh scope changes"
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 disabled:opacity-50"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {role === "CLIENT" ? (
        <div className="mt-4 space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            What would you like to change?
            <textarea
              value={requestedChange}
              onChange={(event) => setRequestedChange(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Describe the requested project change…"
              className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          {requirements.length ? (
            <label className="block text-xs font-semibold text-slate-700">
              Related requirement (optional)
              <select
                value={affectedRequirementId}
                onChange={(event) => setAffectedRequirementId(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">General project change</option>
                {requirements.map((requirement) => (
                  <option key={requirement.id} value={requirement.id}>
                    {requirement.description}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block text-xs font-semibold text-slate-700">
            Why is this changing? (optional)
            <input
              value={explanation}
              onChange={(event) => setExplanation(event.target.value)}
              maxLength={1000}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={requestedChange.trim().length < 10 || Boolean(busyId)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busyId === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Send for developer review
          </button>
        </div>
      ) : null}

      {notice ? (
        <p role="status" className="mt-3 text-sm text-emerald-700">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Retry
          </button>
        </p>
      ) : null}
      <div className="mt-4 space-y-3">
        {loading ? <p className="text-sm text-slate-500">Loading scope change history…</p> : null}
        {!loading && items.length === 0 ? (
          <p className="text-sm text-slate-500">No scope changes have been proposed.</p>
        ) : null}
        {items.map((item) => (
          <article key={item.id} className="rounded-xl border border-white bg-white/75 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.status === "PENDING" ? "bg-amber-50 text-amber-800" : item.status === "ACCEPTED" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-700"}`}
              >
                {item.status === "PENDING"
                  ? "Awaiting developer review"
                  : item.status === "ACCEPTED"
                    ? "Accepted"
                    : "Declined"}
              </span>
              <time className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</time>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm font-medium text-slate-900">{item.requestedChange}</p>
            {item.explanation ? <p className="mt-1 text-sm text-slate-600">{item.explanation}</p> : null}
            {item.affectedRequirement ? (
              <p className="mt-2 text-xs text-indigo-700">
                Related requirement: {item.affectedRequirement.description}
              </p>
            ) : null}
            {item.sourceMessage ? (
              <p className="mt-2 text-xs text-slate-500">Original client request retained as project evidence.</p>
            ) : null}
            {item.impact ? (
              <div className="mt-3 rounded-xl border border-indigo-200/80 bg-indigo-50/75 p-3 text-xs text-slate-700">
                <p className="font-bold text-indigo-950">Impact Assessment</p>
                <p className="mt-1 leading-relaxed text-slate-700">{item.impact.summary}</p>
                {item.impact.affectedModules.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.impact.affectedModules.map((mod) => (
                      <span
                        key={mod}
                        className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-800"
                      >
                        {mod}
                      </span>
                    ))}
                  </div>
                ) : null}
                <p className="mt-2 text-[11px] text-slate-600">
                  Affected requirements: <strong>{item.impact.affectedRequirementIds.length}</strong> · Technical
                  plans: <strong>{item.impact.affectedTechnicalPlanIds.length}</strong>
                </p>
                {item.impact.deliveryConstraints.length > 0 ? (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-slate-600">
                    {item.impact.deliveryConstraints.map((constraint, idx) => (
                      <li key={idx}>{constraint}</li>
                    ))}
                  </ul>
                ) : null}
                <p className="mt-2 border-l-2 border-indigo-300 pl-2 text-[11px] italic text-slate-600">
                  &ldquo;{item.impact.evidenceQuotation}&rdquo;
                </p>
              </div>
            ) : null}
            {role === "DEVELOPER" && item.status === "PENDING" ? (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => void review(item, "ACCEPTED")}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {busyId === item.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}{" "}
                  Accept
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => void review(item, "REJECTED")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" /> Decline
                </button>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </GlassCard>
  );
}
