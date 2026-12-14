"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import type {
  AgreementStatus,
  BriefDraftView,
  ClientAuditEvent,
  ClientRequirement,
  InterviewStatus,
} from "@/lib/api/client-portal";

export function ProjectSummarySection({
  brief,
  aiSummary,
}: {
  brief: BriefDraftView | null;
  aiSummary: string | null;
}) {
  const purpose = brief?.objective || aiSummary;
  const scopeItems = brief?.scope ?? [];
  const deliverables = brief?.deliverables ?? [];

  return (
    <GlassCard className="p-6">
      <div className="flex items-center gap-2">
        <FileText className="h-4.5 w-4.5 text-[#7C3AED]" />
        <h3 className="text-[16px] font-bold text-[#0f172a]">Project Summary</h3>
      </div>

      {!purpose && scopeItems.length === 0 && deliverables.length === 0 ? (
        <p className="mt-3 text-[13.5px] leading-relaxed text-[#64748b]">
          No project summary has been generated yet. Continue your AI Discovery conversation so CLARIVO can synthesize
          your purpose, proposed solution, and expected outcomes.
        </p>
      ) : (
        <div className="mt-4 space-y-4 text-[13.5px] leading-relaxed text-[#334155]">
          <div>
            <p className="text-[11.5px] font-bold tracking-wide text-[#64748b] uppercase">
              Project Purpose &amp; Understanding
            </p>
            <p className="mt-1">{purpose}</p>
          </div>

          {scopeItems.length > 0 ? (
            <div>
              <p className="text-[11.5px] font-bold tracking-wide text-[#64748b] uppercase">Proposed Solution Scope</p>
              <ul className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {scopeItems.slice(0, 6).map((item) => (
                  <li key={item} className="flex items-start gap-2 rounded-lg bg-white/80 px-3 py-2 text-[13px]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {deliverables.length > 0 ? (
            <div>
              <p className="text-[11.5px] font-bold tracking-wide text-[#64748b] uppercase">Expected Outcomes</p>
              <ul className="mt-1.5 flex flex-wrap gap-2">
                {deliverables.map((item) => (
                  <li
                    key={item}
                    className="rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-3 py-1 text-[12px] font-medium text-[#5b21b6]"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </GlassCard>
  );
}

export function BusinessGoalsCard({ brief, aiSummary }: { brief: BriefDraftView | null; aiSummary: string | null }) {
  const objectives = brief?.objectives?.length
    ? brief.objectives
    : brief?.objective
      ? [brief.objective]
      : aiSummary
        ? [aiSummary]
        : [];
  const responsibilities = brief?.clientResponsibilities ?? [];
  const outcomes = brief?.deliverables ?? [];

  return (
    <GlassCard className="p-6">
      <div className="flex items-center gap-2">
        <Target className="h-4.5 w-4.5 text-[#7C3AED]" />
        <h3 className="text-[15.5px] font-bold text-[#0f172a]">Business Goals</h3>
      </div>

      {objectives.length === 0 && responsibilities.length === 0 && outcomes.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#64748b]">
          Business objectives and expected outcomes will appear here once captured during AI Discovery.
        </p>
      ) : (
        <div className="mt-4 space-y-3 text-[13px] text-[#334155]">
          {objectives.map((obj) => (
            <div key={obj} className="rounded-xl border border-white/90 bg-white/85 p-3">
              <span className="text-[11px] font-bold text-[#5b21b6] uppercase">Objective</span>
              <p className="mt-0.5 leading-relaxed">{obj}</p>
            </div>
          ))}
          {outcomes.length > 0 ? (
            <div>
              <span className="text-[11px] font-bold text-[#64748b] uppercase">Expected Outcomes</span>
              <ul className="mt-1.5 space-y-1.5">
                {outcomes.slice(0, 4).map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </GlassCard>
  );
}

export function CoreFeaturesCard({ requirements }: { requirements: ClientRequirement[] }) {
  const confirmed = requirements.filter((r) => r.classification === "CONFIRMED");

  return (
    <GlassCard className="p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4.5 w-4.5 text-[#2563EB]" />
          <h3 className="text-[15.5px] font-bold text-[#0f172a]">Core Features</h3>
        </div>
        <Link href="/client/requirements" className="text-[12px] font-semibold text-[#2563EB] hover:underline">
          View all ({requirements.length})
        </Link>
      </div>

      {confirmed.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#64748b]">
          No confirmed features yet. Confirm requirements during your AI Discovery conversation to see them here.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {confirmed.slice(0, 5).map((req) => (
            <li
              key={req.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-white/90 bg-white/85 p-3 text-[13px]"
            >
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                <span className="font-medium text-[#0f172a]">{req.description}</span>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                Confirmed
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}

export function ProjectDetailsCard({
  brief,
  requirements,
}: {
  brief: BriefDraftView | null;
  requirements: ClientRequirement[];
}) {
  const constraints = brief?.nonFunctionalRequirements ?? [];
  const hasFunctional = requirements.some((r) => r.category === "FUNCTIONAL");

  const details = [
    {
      label: "Project Type",
      value: brief?.projectType ?? (hasFunctional ? "Custom Software / Web Application" : "Not specified"),
    },
    { label: "Target Platforms", value: brief?.targetPlatforms?.join(", ") || "Not specified" },
    { label: "Target Audience", value: brief?.targetAudience?.join(", ") || "Not specified" },
    { label: "Estimated Budget", value: brief?.estimatedBudget ?? "Not specified" },
    { label: "Expected Timeline", value: brief?.expectedTimeline ?? "Not specified" },
    { label: "Technology Preferences", value: brief?.technologyPreferences?.join(", ") || "Not specified" },
    {
      label: "Project Constraints",
      value: constraints.length > 0 ? constraints.join("; ") : "Not specified",
    },
  ];

  return (
    <GlassCard className="p-6">
      <h3 className="text-[15.5px] font-bold text-[#0f172a]">Project Details</h3>
      <p className="mt-0.5 text-[12.5px] text-[#64748b]">Structured specifications captured from your project brief</p>

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {details.map((item) => (
          <div key={item.label} className="rounded-xl border border-white/90 bg-white/80 p-3.5">
            <dt className="text-[11px] font-bold tracking-wide text-[#64748b] uppercase">{item.label}</dt>
            <dd
              className={`mt-1 text-[13px] font-medium ${
                item.value === "Not specified" ? "text-[#94a3b8] italic" : "text-[#0f172a]"
              }`}
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </GlassCard>
  );
}

export function RecentActivityCard({ activity }: { activity: ClientAuditEvent[] }) {
  return (
    <GlassCard className="p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4.5 w-4.5 text-[#2563EB]" />
          <h3 className="text-[15.5px] font-bold text-[#0f172a]">Recent Activity</h3>
        </div>
        <Link href="/client/updates" className="text-[12px] font-semibold text-[#2563EB] hover:underline">
          Full timeline
        </Link>
      </div>

      {activity.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#64748b]">
          No activity events recorded yet. Milestones will appear here as discovery and approvals progress.
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {activity.slice(0, 5).map((ev) => (
            <li
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/90 bg-white/80 px-3.5 py-2.5 text-[12.5px]"
            >
              <span className="font-semibold text-[#0f172a]">
                {ev.action
                  .replace(/_/g, " ")
                  .toLowerCase()
                  .replace(/(^|\s)\S/g, (c) => c.toUpperCase())}
              </span>
              <span className="inline-flex items-center gap-1 text-[11.5px] text-[#64748b]">
                <Clock className="h-3 w-3" />
                {new Date(ev.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}

export function ProjectNextActionCard({
  interviewStatus,
  agreementStatus,
  hasSharedSnapshot,
  projectId,
}: {
  interviewStatus: InterviewStatus | null;
  agreementStatus: AgreementStatus | null;
  hasSharedSnapshot: boolean;
  projectId?: string | null;
}) {
  const isDiscoveryIncomplete = interviewStatus !== "COMPLETED";
  const interviewHref = projectId
    ? `/client/interview?projectId=${encodeURIComponent(projectId)}`
    : "/client/interview";

  if (isDiscoveryIncomplete) {
    return (
      <section className="flex flex-col justify-between gap-4 rounded-[20px] border border-[#ddd6fe] bg-[linear-gradient(135deg,rgba(243,239,255,0.95)_0%,rgba(238,242,255,0.92)_100%)] p-6 shadow-[0_14px_34px_-16px_rgba(124,58,237,0.28)] sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-bold tracking-wide text-[#5b21b6] uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Recommended Next Step</span>
          </div>
          <h3 className="text-[18px] font-extrabold text-[#0f172a]">Continue your discovery</h3>
          <p className="max-w-2xl text-[13.5px] text-[#475569]">
            Let&apos;s finalize your project requirements and turn your idea into a developer-ready project plan.
          </p>
        </div>

        <Link
          href={interviewHref}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] transition hover:brightness-105"
        >
          <span>Continue AI Discovery</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    );
  }

  if (hasSharedSnapshot && agreementStatus !== "APPROVED") {
    return (
      <section className="flex flex-col justify-between gap-4 rounded-[20px] border border-[#ddd6fe] bg-[linear-gradient(135deg,rgba(243,239,255,0.95)_0%,rgba(238,242,255,0.92)_100%)] p-6 shadow-[0_14px_34px_-16px_rgba(124,58,237,0.28)] sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-bold tracking-wide text-[#5b21b6] uppercase">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Action Ready</span>
          </div>
          <h3 className="text-[18px] font-extrabold text-[#0f172a]">Review &amp; Approve Project Agreement</h3>
          <p className="max-w-2xl text-[13.5px] text-[#475569]">
            Your developer has shared a project brief snapshot. Review the final scope and record your approval.
          </p>
        </div>

        <Link
          href="/client/agreement"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] transition hover:brightness-105"
        >
          <span>Review Agreement</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col justify-between gap-4 rounded-[20px] border border-emerald-200 bg-emerald-50/85 p-6 sm:flex-row sm:items-center">
      <div className="space-y-1">
        <h3 className="text-[17px] font-extrabold text-emerald-950">Discovery Complete</h3>
        <p className="text-[13.5px] text-emerald-800">
          Your project requirements and discovery summary are synced with your developer.
        </p>
      </div>
      <Link
        href="/client/summary"
        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] transition hover:brightness-105"
      >
        <span>View Discovery Summary</span>
        <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}
