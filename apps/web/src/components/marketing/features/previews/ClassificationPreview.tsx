"use client";

export function ClassificationPreview() {
  const buckets = [
    { label: "Confirmed", count: 8, bg: "bg-emerald-50/90", text: "text-emerald-700", border: "border-emerald-200/80" },
    { label: "Unclear", count: 3, bg: "bg-amber-50/90", text: "text-amber-700", border: "border-amber-200/80" },
    { label: "Missing", count: 2, bg: "bg-rose-50/90", text: "text-rose-700", border: "border-rose-200/80" },
  ];

  const rows = [
    { name: "Email & OAuth Sign-In", status: "Confirmed", badge: "bg-emerald-100/90 text-emerald-700" },
    { name: "Cancellation Refund Window", status: "Unclear", badge: "bg-amber-100/90 text-amber-700" },
    { name: "Payout Tax Compliance", status: "Missing", badge: "bg-rose-100/90 text-rose-700" },
  ];

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-2">
        {buckets.map((bucket) => (
          <div key={bucket.label} className={`rounded-xl border ${bucket.border} ${bucket.bg} px-2.5 py-2 text-center`}>
            <div className={`text-base font-bold leading-none ${bucket.text}`}>{bucket.count}</div>
            <div className="mt-1 text-[10px] font-semibold text-[#3C4B72]">{bucket.label}</div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        {rows.map((row) => (
          <div
            key={row.name}
            className="flex items-center justify-between rounded-lg border border-white/80 bg-white/75 px-3 py-2"
          >
            <span className="truncate pr-2 text-[11.5px] font-medium text-[#111B36]">{row.name}</span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${row.badge}`}>
              {row.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
