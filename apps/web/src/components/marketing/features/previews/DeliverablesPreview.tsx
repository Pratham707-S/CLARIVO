"use client";

import { useState } from "react";
import { Check } from "lucide-react";

const INITIAL_DELIVERABLES = [
  { id: "auth", label: "Role-based Auth & Coach Onboarding", done: true },
  { id: "calendar", label: "15-min Slot Lock & Calendar Sync", done: true },
  { id: "payouts", label: "Studio Payout Report Export (CSV)", done: false },
];

export function DeliverablesPreview() {
  const [items, setItems] = useState(INITIAL_DELIVERABLES);

  const toggleItem = (id: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
  };

  const completedCount = items.filter((item) => item.done).length;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#4C5C84]">
        <span>Milestone 01 Sign-off</span>
        <span className="rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10px] text-emerald-800">
          {completedCount} of {items.length} ready
        </span>
      </div>

      <div className="space-y-1.5">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              toggleItem(item.id);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg border border-white/85 bg-white/80 px-2.5 py-2 text-left transition-colors hover:bg-white"
          >
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                item.done
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-300 bg-white text-transparent"
              }`}
            >
              <Check className="h-3 w-3" />
            </span>
            <span className={`text-[11px] font-medium ${item.done ? "text-[#111B36]" : "text-[#4C5C84]"}`}>
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
