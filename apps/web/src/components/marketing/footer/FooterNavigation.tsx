"use client";

import Link from "next/link";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";

interface FooterLinkItem {
  label: string;
  href: string;
  pending?: boolean;
}

interface FooterColumn {
  heading: string;
  links: readonly FooterLinkItem[];
}

const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    heading: "Product",
    links: [
      { label: "Features", href: "#features" },
      { label: "How it works", href: "#how-it-works", pending: true },
      { label: "Get started", href: "/signup" },
    ],
  },
  {
    heading: "Resources",
    links: [
      { label: "Use cases", href: "#use-cases", pending: true },
      { label: "Contact", href: "#contact", pending: true },
    ],
  },
  {
    heading: "Legal",
    links: [
      { label: "Privacy", href: "#privacy", pending: true },
      { label: "Terms", href: "#terms", pending: true },
    ],
  },
];

export function FooterNavigation() {
  return (
    <div className="grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-4 lg:gap-x-12">
      {/* Column 1: Brand anchor */}
      <div className="col-span-2 md:col-span-1">
        <ClarivoLogo href="/" />
        <p className="mt-3 text-[13.5px] leading-relaxed text-[#4C5C84]">Your AI Business Analyst.</p>
      </div>

      {/* Columns 2-4: Product, Resources, Legal */}
      {FOOTER_COLUMNS.map((column) => (
        <div key={column.heading}>
          <h3 className="text-[12.5px] font-semibold uppercase tracking-[0.09em] text-[#111B36]">{column.heading}</h3>
          <ul className="mt-4 space-y-2.5">
            {column.links.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  data-pending-route={link.pending ? "true" : undefined}
                  className="text-[14px] font-medium text-[#4C5C84] transition-colors duration-200 hover:text-[#111B36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
