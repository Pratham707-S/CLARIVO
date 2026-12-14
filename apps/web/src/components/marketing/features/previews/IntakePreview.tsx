"use client";

import { Globe, Send } from "lucide-react";

export function IntakePreview() {
  const streams = [
    {
      channel: "Website Intake",
      icon: Globe,
      badge: "Active",
      message: "Discovery form submitted · SaaS MVP brief",
      tone: "bg-blue-50 text-blue-700 border-blue-200/70",
    },
    {
      channel: "Telegram Bot",
      icon: Send,
      badge: "Linked",
      message: "@client_founder replied to 2 follow-up questions",
      tone: "bg-sky-50 text-sky-700 border-sky-200/70",
    },
  ];

  return (
    <div className="space-y-2">
      {streams.map((stream) => {
        const Icon = stream.icon;
        return (
          <div
            key={stream.channel}
            className="rounded-xl border border-white/85 bg-white/80 px-3 py-2.5 shadow-[0_3px_12px_rgba(37,99,235,0.06)]"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#111B36]">
                <Icon className="h-3.5 w-3.5 text-blue-600" />
                {stream.channel}
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${stream.tone}`}>
                {stream.badge}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#4C5C84]">{stream.message}</p>
          </div>
        );
      })}
    </div>
  );
}
