"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  FileText,
  HelpCircle,
  History,
  Home,
  Layers,
  Maximize2,
  MessageSquare,
  Minimize2,
  Plug,
  Send,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";
import {
  DEMO_BLUEPRINT_NODES,
  DEMO_PROJECT,
  DEMO_REQUIREMENTS,
  DEMO_VERSIONS,
  INITIAL_DEMO_INTERVIEW,
  type DemoBlueprintNode,
  type DemoInterviewTurn,
  type RequirementFilter,
  type RightColumnTab,
  type ShowcaseNavView,
} from "./showcase-data";

const SIDEBAR_ITEMS: ReadonlyArray<{ id: ShowcaseNavView; label: string; icon: typeof Home }> = [
  { id: "studio", label: "Discovery Studio", icon: Home },
  { id: "blueprint", label: "Living Blueprint", icon: Workflow },
  { id: "brief", label: "Project Brief", icon: FileText },
  { id: "interview", label: "AI Interview", icon: MessageSquare },
  { id: "versions", label: "Versions", icon: History },
];

const SUMMARY_CARDS: ReadonlyArray<{
  filter: Exclude<RequirementFilter, "ALL">;
  count: number;
  label: string;
  icon: typeof CheckCircle2;
  iconColor: string;
  bgClass: string;
  activeRing: string;
}> = [
  {
    filter: "CONFIRMED",
    count: 8,
    label: "Confirmed",
    icon: CheckCircle2,
    iconColor: "text-emerald-600",
    bgClass: "bg-emerald-50/55 border-emerald-200/75",
    activeRing: "ring-2 ring-emerald-400/70",
  },
  {
    filter: "UNCLEAR",
    count: 3,
    label: "Unclear",
    icon: HelpCircle,
    iconColor: "text-amber-500",
    bgClass: "bg-amber-50/55 border-amber-200/75",
    activeRing: "ring-2 ring-amber-400/70",
  },
  {
    filter: "MISSING",
    count: 4,
    label: "Missing",
    icon: AlertCircle,
    iconColor: "text-rose-500",
    bgClass: "bg-rose-50/55 border-rose-200/75",
    activeRing: "ring-2 ring-rose-400/70",
  },
];

const BLUEPRINT_CHILDREN: ReadonlyArray<{
  id: Exclude<DemoBlueprintNode["id"], "project">;
  label: string;
  icon: typeof Users;
  tint: string;
}> = [
  { id: "users", label: "Users", icon: Users, tint: "text-[#527FA8]" },
  { id: "features", label: "Features", icon: Layers, tint: "text-[#34465B]" },
  { id: "integrations", label: "Integrations", icon: Plug, tint: "text-[#7A81A3]" },
];

const STATUS_BADGE: Record<Exclude<RequirementFilter, "ALL">, { label: string; cls: string }> = {
  CONFIRMED: { label: "Confirmed", cls: "bg-emerald-100/80 text-emerald-700" },
  UNCLEAR: { label: "Unclear", cls: "bg-amber-100/80 text-amber-700" },
  MISSING: { label: "Missing", cls: "bg-rose-100/80 text-rose-700" },
};

interface StudioContentProps {
  enlarged: boolean;
  onToggleEnlarged: () => void;
}

function StudioContent({ enlarged, onToggleEnlarged }: StudioContentProps) {
  const [activeNav, setActiveNav] = useState<ShowcaseNavView>("studio");
  const [rightTab, setRightTab] = useState<RightColumnTab>("blueprint");
  const [filter, setFilter] = useState<RequirementFilter>("ALL");
  const [expandedReqId, setExpandedReqId] = useState<string | null>("req-auth");
  const [selectedNodeId, setSelectedNodeId] = useState<DemoBlueprintNode["id"]>("project");
  const [interviewTurns, setInterviewTurns] = useState<DemoInterviewTurn[]>([...INITIAL_DEMO_INTERVIEW]);
  const [draftAnswer, setDraftAnswer] = useState("");
  const reducedMotion = useReducedMotion();

  const filteredRequirements =
    filter === "ALL" ? DEMO_REQUIREMENTS : DEMO_REQUIREMENTS.filter((req) => req.status === filter);
  const selectedNode = DEMO_BLUEPRINT_NODES[selectedNodeId];

  const handleSummaryClick = (targetFilter: Exclude<RequirementFilter, "ALL">) => {
    setActiveNav("studio");
    setFilter((prev) => (prev === targetFilter ? "ALL" : targetFilter));
  };

  const handleSubmitAnswer = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draftAnswer.trim();
    if (!trimmed) return;
    setInterviewTurns((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, speaker: "Client (Demo)", text: trimmed },
      {
        id: `ai-${Date.now() + 1}`,
        speaker: "CLARIVO AI",
        text: "Simulated response recorded. Requirement brief updated with your clarification.",
      },
    ]);
    setDraftAnswer("");
  };

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[24px] border border-white/85 backdrop-blur-2xl",
        "bg-[linear-gradient(145deg,rgba(255,255,255,0.76)_0%,rgba(230,238,246,0.54)_100%)]",
        "shadow-[0_18px_48px_rgba(36,56,85,0.1),inset_0_1px_0_rgba(255,255,255,0.88)]",
        enlarged ? "p-5 sm:p-7" : "p-3.5 sm:p-5",
      )}
    >
      {/* Subtle internal glass reflections */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[linear-gradient(180deg,rgba(255,255,255,0.55)_0%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-[#A9AEC8]/15 blur-2xl"
      />

      {/* Top Window Bar */}
      <div className="relative flex items-center justify-between gap-2 border-b border-white/60 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none">
            <defs>
              <linearGradient id="clarivo-panel-star" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#759FC8" />
                <stop offset="55%" stopColor="#B8C9DE" />
                <stop offset="100%" stopColor="#A9AEC8" />
              </linearGradient>
            </defs>
            <path
              d="M12 1.5L14.8 9.2L22.5 12L14.8 14.8L12 22.5L9.2 14.8L1.5 12L9.2 9.2L12 1.5Z"
              fill="url(#clarivo-panel-star)"
            />
          </svg>
          <span className="text-[13.5px] font-extrabold tracking-tight text-[#0f172a]">CLARIVO</span>
          <span className="truncate rounded-full border border-[rgba(170,183,197,0.38)] bg-white/60 px-2 py-0.5 font-mono text-[9.5px] font-medium text-[#475569]">
            Interactive Demo · Sample Data
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleEnlarged}
          aria-label={enlarged ? "Close enlarged showcase" : "Expand product showcase"}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/85 bg-white/55 text-slate-600 transition-colors hover:bg-white/85 hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {enlarged ? (
            <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.9} />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.9} />
          )}
        </button>
      </div>

      {/* Mobile Compact Navigation Pills */}
      <div className="relative mt-2.5 flex gap-1 overflow-x-auto pb-1 lg:hidden">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors",
                active ? "bg-white/85 font-semibold text-[#182332] shadow-2xs" : "bg-white/40 text-[#475569]",
              )}
            >
              <Icon className="h-3 w-3" strokeWidth={1.9} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main 3-Column Studio Grid */}
      <div className="relative mt-3 grid gap-3.5 lg:grid-cols-[152px_1.2fr_0.95fr]">
        {/* Interactive Sidebar */}
        <aside aria-label="Demo workspace navigation" className="hidden flex-col gap-1 lg:flex">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11.5px] transition-colors focus-visible:outline-2 focus-visible:outline-blue-600",
                  active
                    ? "border border-white/90 bg-white/70 font-semibold text-[#182332] shadow-2xs"
                    : "font-medium text-[#475569] hover:bg-white/45 hover:text-[#111827]",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Center Main View (Switches smoothly by Sidebar Selection) */}
        <div className="rounded-2xl border border-white/80 bg-white/42 p-3.5 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] backdrop-blur-md">
          <AnimatePresence mode="wait">
            {activeNav === "studio" ? (
              <motion.div
                key="studio"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
              >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <h2 className="text-[14.5px] font-bold tracking-tight text-[#0f172a] sm:text-[15px]">Project Analysis</h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {filter !== "ALL" ? (
                        <button
                          type="button"
                          onClick={() => setFilter("ALL")}
                          className="cursor-pointer rounded-full border border-[rgba(170,183,197,0.45)] bg-white/75 px-2 py-0.5 text-[10px] font-semibold text-[#527FA8]"
                        >
                          Show all
                        </button>
                      ) : null}
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 sm:px-2.5 sm:text-[10.5px]">
                        <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                        Analysis Complete
                      </span>
                    </div>
                  </div>

                {/* Filterable Summary Cards */}
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {SUMMARY_CARDS.map((card) => {
                    const Icon = card.icon;
                    const isSelected = filter === card.filter;
                    return (
                      <button
                        key={card.label}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSummaryClick(card.filter)}
                        className={cn(
                          "cursor-pointer rounded-xl border px-2.5 py-2 text-center transition-all hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-blue-600",
                          card.bgClass,
                          isSelected ? card.activeRing : "",
                        )}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <Icon className={`h-3.5 w-3.5 ${card.iconColor}`} strokeWidth={2.1} />
                          <span className="text-[15px] font-bold text-[#0f172a]">{card.count}</span>
                        </div>
                        <p className="mt-0.5 text-[10.5px] font-medium text-slate-600">{card.label}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Clickable Requirement Rows */}
                <div className="mt-3 space-y-1.5">
                  {filteredRequirements.map((row) => {
                    const isOpen = expandedReqId === row.id;
                    const badge = STATUS_BADGE[row.status];
                    return (
                      <div
                        key={row.id}
                        className="overflow-hidden rounded-xl border border-white/80 bg-white/55 transition-colors hover:bg-white/75"
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setExpandedReqId((prev) => (prev === row.id ? null : row.id))}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          <span className="truncate text-[11.5px] font-medium text-[#0f172a]">{row.title}</span>
                          <div className="flex shrink-0 items-center gap-1">
                            <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <ChevronRight
                              className={cn("h-3 w-3 text-slate-400 transition-transform", isOpen ? "rotate-90" : "")}
                              strokeWidth={2}
                            />
                          </div>
                        </button>
                        {isOpen ? (
                          <div className="border-t border-slate-200/50 bg-white/50 px-3 py-2 text-left">
                            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#527FA8]">
                              {row.detailLabel}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-600">{row.detailText}</p>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            ) : null}

            {activeNav === "blueprint" ? (
              <motion.div
                key="blueprint-view"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="space-y-2.5 text-left"
              >
                <h2 className="text-[15px] font-bold text-[#0f172a]">Living Blueprint Details</h2>
                <p className="text-[11.5px] text-slate-600">
                  Select any node in the Blueprint graph to inspect mapped requirements and dependencies.
                </p>
                <div className="rounded-xl border border-white/85 bg-white/60 p-3">
                  <p className="text-[12px] font-semibold text-[#182332]">{selectedNode.label} Node</p>
                  <p className="mt-1 text-[11px] text-slate-600">{selectedNode.summary}</p>
                  <ul className="mt-2 space-y-1">
                    {selectedNode.items.map((item) => (
                      <li key={item} className="flex items-center gap-1.5 text-[11px] font-medium text-[#0f172a]">
                        <CheckCircle2 className="h-3 w-3 text-[#527FA8]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            ) : null}

            {activeNav === "brief" ? (
              <motion.div
                key="brief-view"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="space-y-2.5 text-left"
              >
                <h2 className="text-[15px] font-bold text-[#0f172a]">{DEMO_PROJECT.title}</h2>
                <p className="text-[11.5px] leading-relaxed text-slate-600">{DEMO_PROJECT.objective}</p>
                <div className="rounded-xl border border-white/85 bg-white/60 p-3">
                  <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                    Deliverables (Sample)
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {DEMO_PROJECT.deliverables.map((item) => (
                      <li key={item} className="flex items-center gap-1.5 text-[11px] font-medium text-[#0f172a]">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            ) : null}

            {activeNav === "interview" ? (
              <motion.div
                key="interview-view"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="space-y-2.5 text-left"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-bold text-[#0f172a]">AI Interview (Simulated)</h2>
                  <span className="font-mono text-[9.5px] text-slate-500">Demo Thread</span>
                </div>
                <div className="max-h-[155px] space-y-2 overflow-y-auto pr-1">
                  {interviewTurns.map((turn) => (
                    <div
                      key={turn.id}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-[11px]",
                        turn.speaker === "CLARIVO AI"
                          ? "border-[rgba(170,183,197,0.45)] bg-[rgba(230,238,246,0.65)] text-[#111827]"
                          : "border-white/85 bg-white/75 text-slate-700",
                      )}
                    >
                      <p className="font-mono text-[9px] font-semibold uppercase text-[#527FA8]">{turn.speaker}</p>
                      <p className="mt-0.5 leading-snug">{turn.text}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSubmitAnswer} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draftAnswer}
                    onChange={(event) => setDraftAnswer(event.target.value)}
                    placeholder="Type a simulated answer..."
                    aria-label="Simulated interview answer"
                    className="min-w-0 flex-1 rounded-xl border border-white/90 bg-white/75 px-3 py-1.5 text-[11px] text-[#111827] placeholder:text-[#64748B] focus:border-[#759FC8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Send simulated answer"
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#182332] text-white transition-colors hover:bg-[#223044]"
                  >
                    <Send className="h-3 w-3" />
                  </button>
                </form>
              </motion.div>
            ) : null}

            {activeNav === "versions" ? (
              <motion.div
                key="versions-view"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="space-y-2 text-left"
              >
                <h2 className="text-[15px] font-bold text-[#0f172a]">Requirement Revisions</h2>
                <div className="space-y-1.5">
                  {DEMO_VERSIONS.map((item) => (
                    <div key={item.version} className="rounded-xl border border-white/85 bg-white/60 px-3 py-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-bold text-[#527FA8]">{item.version}</span>
                        <span className="font-mono text-[9.5px] text-slate-500">{item.timestamp}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600">{item.summary}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Right Interactive Column (Requirements / Blueprint / Brief Tabs) */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/80 bg-white/38 p-3.5 shadow-[0_8px_24px_-12px_rgba(37,99,235,0.1)] backdrop-blur-md">
          {/* Functional Tabs */}
          <div
            role="tablist"
            aria-label="Showcase right panel tabs"
            className="flex items-center justify-center gap-5 border-b border-white/60 pb-2 text-[11px] font-medium"
          >
            {(
              [
                { id: "requirements", label: "Requirements" },
                { id: "blueprint", label: "Blueprint" },
                { id: "brief", label: "Brief" },
              ] as const
            ).map((tab) => {
              const active = rightTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRightTab(tab.id)}
                  className={cn(
                    "relative cursor-pointer pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600",
                    active ? "font-semibold text-[#182332]" : "text-[#64748B] hover:text-[#111827]",
                  )}
                >
                  {tab.label}
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 -bottom-[9px] left-0 h-[2px] rounded-full bg-[#759FC8]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Right Tab Content */}
          <div className="mt-3 flex-1">
            {rightTab === "blueprint" ? (
              <div className="relative flex flex-col items-center py-1">
                <button
                  type="button"
                  onClick={() => setSelectedNodeId("project")}
                  className={cn(
                    "relative z-10 cursor-pointer rounded-xl bg-[#182332] px-5 py-2 text-[12px] font-semibold text-white shadow-[0_6px_16px_rgba(17,24,39,0.16)] transition-transform hover:scale-105",
                    selectedNodeId === "project" ? "ring-2 ring-[#B8C9DE]" : "",
                  )}
                >
                  Project
                </button>

                <svg
                  aria-hidden="true"
                  viewBox="0 0 240 50"
                  className="h-[50px] w-full max-w-[240px] overflow-visible"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="bp-line-left" x1="120" y1="0" x2="36" y2="50" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#759FC8" />
                      <stop offset="100%" stopColor="#B8C9DE" />
                    </linearGradient>
                    <linearGradient id="bp-line-mid" x1="120" y1="0" x2="120" y2="50" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#759FC8" />
                      <stop offset="100%" stopColor="#A9AEC8" />
                    </linearGradient>
                    <linearGradient id="bp-line-right" x1="120" y1="0" x2="204" y2="50" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#A9AEC8" />
                      <stop offset="100%" stopColor="#B8C9DE" />
                    </linearGradient>
                  </defs>
                  <path
                    data-blueprint-line
                    d="M120 0 C120 24, 36 20, 36 48"
                    stroke="url(#bp-line-left)"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    data-blueprint-line
                    d="M120 0 L120 48"
                    stroke="url(#bp-line-mid)"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    data-blueprint-line
                    d="M120 0 C120 24, 204 20, 204 48"
                    stroke="url(#bp-line-right)"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>

                <div className="grid w-full max-w-[248px] grid-cols-3 gap-2">
                  {BLUEPRINT_CHILDREN.map((node) => {
                    const Icon = node.icon;
                    const active = selectedNodeId === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedNodeId(node.id)}
                        className="flex cursor-pointer flex-col items-center gap-1 rounded-lg py-0.5 focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-full border border-white/90 bg-white/80 shadow-[0_4px_12px_rgba(36,56,85,0.08)] transition-transform hover:scale-105",
                            active ? "ring-2 ring-[#759FC8]" : "",
                          )}
                        >
                          <Icon className={`h-3.5 w-3.5 ${node.tint}`} strokeWidth={2} />
                        </span>
                        <span
                          className={cn("text-[10.5px] font-semibold", active ? "text-[#182332]" : "text-[#475569]")}
                        >
                          {node.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Node Detail Pill */}
                <div className="mt-3 w-full rounded-xl border border-white/80 bg-white/55 px-3 py-2 text-left">
                  <p className="text-[10.5px] font-bold text-[#182332]">{selectedNode.label}</p>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-slate-600">{selectedNode.summary}</p>
                </div>
              </div>
            ) : null}

            {rightTab === "requirements" ? (
              <div className="space-y-1.5 text-left">
                {DEMO_REQUIREMENTS.map((req) => (
                  <div key={req.id} className="rounded-xl border border-white/80 bg-white/55 px-3 py-2">
                    <p className="text-[11px] font-semibold text-[#0f172a]">{req.title}</p>
                    <p className="mt-0.5 text-[10px] text-slate-600">{req.detailText}</p>
                  </div>
                ))}
              </div>
            ) : null}

            {rightTab === "brief" ? (
              <div className="space-y-2 rounded-xl border border-white/80 bg-white/55 p-3 text-left">
                <p className="text-[11.5px] font-bold text-[#0f172a]">{DEMO_PROJECT.title}</p>
                <p className="text-[10.5px] leading-snug text-slate-600">{DEMO_PROJECT.objective}</p>
                <p className="font-mono text-[9.5px] font-semibold uppercase text-[#527FA8]">
                  Open Decisions ({DEMO_PROJECT.openDecisions.length})
                </p>
                <ul className="space-y-1 text-[10.5px] text-slate-600">
                  {DEMO_PROJECT.openDecisions.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Miniature CLARIVO Discovery Studio & Living Blueprint glass panel with enlarged modal view.
 */
export function CentralAnalysisPanel() {
  const [enlarged, setEnlarged] = useState(false);

  useEffect(() => {
    if (!enlarged) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEnlarged(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [enlarged]);

  return (
    <>
      <StudioContent enlarged={false} onToggleEnlarged={() => setEnlarged(true)} />

      <AnimatePresence>
        {enlarged ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Enlarged CLARIVO product showcase"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm sm:p-8"
            onClick={() => setEnlarged(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative max-h-[90dvh] w-full max-w-[1060px] overflow-y-auto"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Close enlarged showcase dialog"
                onClick={() => setEnlarged(false)}
                className="sr-only"
              >
                Close
              </button>
              <StudioContent enlarged onToggleEnlarged={() => setEnlarged(false)} />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setEnlarged(false)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/85 bg-white/85 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm hover:bg-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Close Preview (Esc)</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
