"use client";

import type { ClarivoFeature, FeaturePreviewId } from "./feature-data";
import { AnalysisPreview } from "./previews/AnalysisPreview";
import { BlueprintPreview } from "./previews/BlueprintPreview";
import { BriefPreview } from "./previews/BriefPreview";
import { ClarificationPreview } from "./previews/ClarificationPreview";
import { ClassificationPreview } from "./previews/ClassificationPreview";
import { ConversationPreview } from "./previews/ConversationPreview";
import { DeliverablesPreview } from "./previews/DeliverablesPreview";
import { EvidencePreview } from "./previews/EvidencePreview";
import { IntakePreview } from "./previews/IntakePreview";
import { ScopePreview } from "./previews/ScopePreview";

const PREVIEW_MAP: Record<FeaturePreviewId, () => React.JSX.Element> = {
  analysis: AnalysisPreview,
  classification: ClassificationPreview,
  evidence: EvidencePreview,
  clarification: ClarificationPreview,
  conversation: ConversationPreview,
  intake: IntakePreview,
  scope: ScopePreview,
  deliverables: DeliverablesPreview,
  blueprint: BlueprintPreview,
  brief: BriefPreview,
};

export interface FeatureCardContentProps {
  feature: ClarivoFeature;
}

export function FeatureCardContent({ feature }: FeatureCardContentProps) {
  const Icon = feature.icon;
  const Preview = PREVIEW_MAP[feature.id];

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[22px] border border-white/85 bg-[linear-gradient(145deg,rgba(255,255,255,0.8)_0%,rgba(230,238,246,0.58)_100%)] p-5 text-[#111827] shadow-[0_14px_34px_rgba(36,56,85,0.09),inset_0_1px_0_rgba(255,255,255,0.88)] backdrop-blur-xl select-none">
      {/* Subtle top luminous highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/70 to-transparent"
      />

      {/* Header */}
      <div className="relative z-10 flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_4px_12px_rgba(17,24,39,0.14)]"
          style={{ background: feature.accentGradient }}
        >
          <Icon className="h-5 w-5 text-[#E6EEF6]" strokeWidth={2} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[10px] font-semibold uppercase tracking-[0.1em]"
              style={{ color: feature.accentColor }}
            >
              {feature.tag}
            </span>
          </div>
          <h3 className="mt-0.5 truncate text-[16px] font-semibold tracking-[-0.015em] text-[#111827]">
            {feature.title}
          </h3>
          <p className="mt-0.5 line-clamp-1 text-[12px] text-[#475569]">{feature.summary}</p>
        </div>
      </div>

      {/* Unique Miniature Product Interface */}
      <div className="relative z-10 mt-3.5">
        <Preview />
      </div>
    </div>
  );
}
