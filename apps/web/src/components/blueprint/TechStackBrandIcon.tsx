import { Code2, Database, Layers, Server } from "lucide-react";

interface TechStackBrandIconProps {
  name: string;
  layer?: "frontend" | "backend" | "database" | "integration";
  className?: string;
}

export function TechStackBrandIcon({ name, layer = "frontend", className = "h-5 w-5" }: TechStackBrandIconProps) {
  const normalized = name.toLowerCase();

  if (normalized.includes("next.js") || normalized.includes("nextjs")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="#0F172A" />
        <path
          d="M9 16V8l7.8 9.7M15 8v5.2"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    );
  }

  if (normalized.includes("react")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
        <circle cx="12" cy="12" r="2.1" fill="#0284C7" />
        <ellipse cx="12" cy="12" rx="9.5" ry="3.8" stroke="#0284C7" strokeWidth="1.5" />
        <ellipse
          cx="12"
          cy="12"
          rx="9.5"
          ry="3.8"
          transform="rotate(60 12 12)"
          stroke="#0284C7"
          strokeWidth="1.5"
        />
        <ellipse
          cx="12"
          cy="12"
          rx="9.5"
          ry="3.8"
          transform="rotate(120 12 12)"
          stroke="#0284C7"
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  if (normalized.includes("tailwind")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
        <path
          d="M12 6c-2.67 0-4.33 1.33-5 4 1-1.33 2.17-1.83 3.5-1.5.76.19 1.31.74 1.91 1.35C13.4 10.85 14.53 12 17 12c2.67 0 4.33-1.33 5-4-1 1.33-2.17 1.83-3.5 1.5-.76-.19-1.31-.74-1.91-1.35C15.6 7.15 14.47 6 12 6ZM7 12c-2.67 0-4.33 1.33-5 4 1-1.33 2.17-1.83 3.5-1.5.76.19 1.31.74 1.91 1.35C8.4 16.85 9.53 18 12 18c2.67 0 4.33-1.33 5-4-1 1.33-2.17 1.83-3.5 1.5-.76-.19-1.31-.74-1.91-1.35C10.6 13.15 9.47 12 7 12Z"
          fill="#0EA5E9"
        />
      </svg>
    );
  }

  if (normalized.includes("vite")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
        <path d="M21 4.5 12.4 20a.6.6 0 0 1-1.05 0L3 4.5a.6.6 0 0 1 .65-.88l8.35 1.5 8.35-1.5a.6.6 0 0 1 .65.88Z" fill="#6366F1" />
        <path d="M15.8 3.5 10.6 4.6l-.6 6.7 2.4-.6-.7 4.8 4.4-7-2.6.6 2.3-5.6Z" fill="#FACC15" />
      </svg>
    );
  }

  if (normalized.includes("node")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
        <path
          d="M12 2.5 20 7v10l-8 4.5L4 17V7l8-4.5Z"
          fill="#16A34A"
          fillOpacity="0.14"
          stroke="#15803D"
          strokeWidth="1.6"
        />
        <text x="12" y="14.5" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#15803D">
          JS
        </text>
      </svg>
    );
  }

  if (normalized.includes("express")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect x="2.5" y="4.5" width="19" height="15" rx="4" fill="#0F172A" />
        <text x="12" y="14.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="#F8FAFC">
          Ex
        </text>
      </svg>
    );
  }

  if (normalized.includes("postgres")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
        <ellipse cx="12" cy="6.5" rx="7" ry="3" fill="#2563EB" fillOpacity="0.18" stroke="#2563EB" strokeWidth="1.6" />
        <path d="M5 6.5v10c0 1.66 3.13 3 7 3s7-1.34 7-3v-10" stroke="#2563EB" strokeWidth="1.6" />
        <path d="M5 11.5c0 1.66 3.13 3 7 3s7-1.34 7-3" stroke="#2563EB" strokeWidth="1.4" />
      </svg>
    );
  }

  if (normalized.includes("mongo")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
        <path
          d="M12 3c2.8 3.2 4.5 6.3 4.5 9.8 0 3.2-1.8 5.6-4.5 7.4-2.7-1.8-4.5-4.2-4.5-7.4C7.5 9.3 9.2 6.2 12 3Z"
          fill="#10B981"
          fillOpacity="0.2"
          stroke="#059669"
          strokeWidth="1.6"
        />
        <path d="M12 9v12" stroke="#059669" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (normalized.includes("razorpay")) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
        <rect x="2.5" y="4" width="19" height="16" rx="4" fill="#1D4ED8" />
        <path d="m13.8 7-4.5 5.4h3.2L10.3 17l5.4-6.2h-3.1L13.8 7Z" fill="#93C5FD" />
      </svg>
    );
  }

  if (layer === "database") return <Database className={`${className} text-[#2563EB]`} />;
  if (layer === "backend") return <Server className={`${className} text-[#4F46E5]`} />;
  if (layer === "integration") return <Layers className={`${className} text-[#7C3AED]`} />;
  return <Code2 className={`${className} text-[#2563EB]`} />;
}
