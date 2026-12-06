import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export interface ClarivoLogoProps {
  href?: string;
  className?: string;
}

/**
 * Original CLARIVO 4-point sparkle mark + wordmark preserved from Experiment A.
 */
export function ClarivoLogo({ href = "/", className }: ClarivoLogoProps) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
        className,
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[26px] w-[26px] shrink-0" fill="none">
        <defs>
          <linearGradient id="clarivo-nav-star" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#759FC8" />
            <stop offset="55%" stopColor="#B8C9DE" />
            <stop offset="100%" stopColor="#A9AEC8" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.5L14.8 9.2L22.5 12L14.8 14.8L12 22.5L9.2 14.8L1.5 12L9.2 9.2L12 1.5Z"
          fill="url(#clarivo-nav-star)"
        />
      </svg>
      <span className="text-[17px] font-extrabold tracking-tight text-[#0f172a]">CLARIVO</span>
    </Link>
  );
}
