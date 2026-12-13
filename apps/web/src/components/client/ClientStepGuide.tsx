"use client";

import { PageGuidance } from "@/components/shared/PageGuidance";

export interface ClientStepGuideProps {
  pageTitle: string;
  purpose: string;
  actionRequired: string;
  reachesDeveloper: string;
  nextStep: string;
  nextActor: "You (Client)" | "Your Developer" | "Both Parties" | "Complete";
  primaryActionHref?: string;
  primaryActionLabel?: string;
  secondaryActionHref?: string;
  secondaryActionLabel?: string;
  secondaryExternalTab?: boolean;
  className?: string;
}

export function ClientStepGuide({
  pageTitle,
  purpose,
  actionRequired,
  reachesDeveloper,
  nextStep,
  nextActor,
  primaryActionHref,
  primaryActionLabel,
  secondaryActionHref,
  secondaryActionLabel,
  secondaryExternalTab,
  className,
}: ClientStepGuideProps) {
  const badgeTone =
    nextActor === "Complete"
      ? "emerald"
      : nextActor === "Your Developer"
        ? "indigo"
        : nextActor === "Both Parties"
          ? "amber"
          : "blue";

  return (
    <PageGuidance
      pageTitle={pageTitle}
      purpose={purpose}
      actionRequired={actionRequired}
      connectionHeading="What reaches your developer"
      connectionDetail={reachesDeveloper}
      nextStep={nextStep}
      badgeLabel={`Next actor: ${nextActor}`}
      badgeTone={badgeTone}
      primaryAction={
        primaryActionHref && primaryActionLabel
          ? { href: primaryActionHref, label: primaryActionLabel }
          : null
      }
      secondaryAction={
        secondaryActionHref && secondaryActionLabel
          ? { href: secondaryActionHref, label: secondaryActionLabel, ...(secondaryExternalTab ? { externalTab: true } : {}) }
          : null
      }
      {...(className ? { className } : {})}
    />
  );
}
