"use client";

export function BlueprintPreview() {
  const nodes = [
    { label: "Auth", color: "border-[rgba(170,183,197,0.45)] bg-[#E6EEF6]/85 text-[#34465B]" },
    { label: "Booking", color: "border-[rgba(170,183,197,0.45)] bg-white/85 text-[#182332]" },
    { label: "Stripe", color: "border-[rgba(170,183,197,0.45)] bg-[#E6EEF6]/85 text-[#34465B]" },
  ];

  return (
    <div className="rounded-xl border border-white/85 bg-white/75 p-3">
      <div className="flex flex-col items-center">
        <div className="rounded-lg bg-[#182332] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-[0_4px_12px_rgba(17,24,39,0.12)]">
          Coaching Portal Core
        </div>

        <svg className="h-6 w-full max-w-[220px]" viewBox="0 0 220 24" fill="none" aria-hidden="true">
          <path d="M110 0V11M110 11H36V24M110 11V24M110 11H184V24" stroke="#B8C9DE" strokeWidth="1.6" />
        </svg>

        <div className="grid w-full grid-cols-3 gap-2">
          {nodes.map((node) => (
            <div
              key={node.label}
              className={`rounded-lg border px-2 py-1.5 text-center text-[10.5px] font-semibold ${node.color}`}
            >
              {node.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
