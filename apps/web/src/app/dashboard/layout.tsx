import type { ReactNode } from "react";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      <div className="mx-auto max-w-7xl px-6 py-8">{children}</div>
    </div>
  );
}
