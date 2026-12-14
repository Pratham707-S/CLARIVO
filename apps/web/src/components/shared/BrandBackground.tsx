import { ExperimentABackground, type ExperimentABackgroundProps } from "@/components/backgrounds/ExperimentABackground";

export type BrandBackgroundProps = ExperimentABackgroundProps;

/**
 * Shared CLARIVO background ported directly from Experiment A (`ExperimentABackground`).
 */
export function BrandBackground(props: BrandBackgroundProps) {
  return <ExperimentABackground {...props} />;
}

export { CenterLightBeam, type CenterLightBeamProps } from "@/components/backgrounds/CenterLightBeam";
export { ExperimentABackground, type ExperimentABackgroundProps } from "@/components/backgrounds/ExperimentABackground";
