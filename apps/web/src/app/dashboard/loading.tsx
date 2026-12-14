import { Loader2 } from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";

export default function DashboardLoading() {
  return (
    <div className="clarivo-dashboard-scope relative flex min-h-dvh w-full items-center justify-center p-6 text-[#0F172A]">
      <DashboardBackground />
      <div className="relative z-10 inline-flex items-center gap-3 rounded-[14px] border border-white/85 bg-white/75 px-5 py-3.5 text-[13.5px] font-medium text-[#64748B] shadow-[0_12px_32px_-12px_rgba(37,99,235,0.14)] backdrop-blur-xl">
        <Loader2 className="h-4 w-4 animate-spin text-[#4F46E5]" />
        <span>Loading Developer Portal...</span>
      </div>
    </div>
  );
}
