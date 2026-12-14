import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { type ReactNode } from "react";
import { JudgeGuideOverlay } from "@/components/judge-guide/JudgeGuideOverlay";
import { JudgeGuideProvider } from "@/components/judge-guide/JudgeGuideProvider";
import { LenisProvider } from "@/providers/LenisProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "CLARIVO — AI Business Analyst & Requirement Structuring",
    template: "%s | CLARIVO",
  },
  description:
    "Transform unclear client requests into evidence-gated requirements, adaptive clarification interviews, and actionable project briefs.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body suppressHydrationWarning className="min-h-dvh text-[var(--color-text-primary)] antialiased">
        <LenisProvider enabled={false}>
          <JudgeGuideProvider>
            {children}
            <JudgeGuideOverlay />
          </JudgeGuideProvider>
        </LenisProvider>
      </body>
    </html>
  );
}
