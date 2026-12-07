import { CircleHelp } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface MissingDecisionIndicatorProps {
  label: string;
  className?: string;
  connectorDirection?: "left" | "right" | "down";
}

/**
 * Restrained amber question indicator visually linked to an ambiguous client message.
 */
export function MissingDecisionIndicator({
  label,
  className,
  connectorDirection = "down",
}: MissingDecisionIndicatorProps) {
  return (
    <div className={cn("inline-flex items-center gap-1.5", className)}>
      {connectorDirection === "left" ? (
        <span aria-hidden="true" className="hidden h-px w-5 border-t border-dashed border-amber-400/80 md:block" />
      ) : null}

      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/90 bg-amber-50/85 px-3 py-1 text-[11.5px] font-semibold text-amber-800 shadow-[0_8px_22px_-8px_rgba(245,158,11,0.3)] backdrop-blur-md">
        <CircleHelp className="h-3.5 w-3.5 text-amber-600" strokeWidth={2.1} />
        <span>{label}</span>
      </span>

      {connectorDirection === "right" ? (
        <span aria-hidden="true" className="hidden h-px w-5 border-t border-dashed border-amber-400/80 md:block" />
      ) : null}
    </div>
  );
}
