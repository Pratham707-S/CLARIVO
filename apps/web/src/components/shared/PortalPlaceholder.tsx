type PortalPlaceholderProps = {
  area: "Client Portal" | "Developer Portal";
  title: string;
  description: string;
};

export function PortalPlaceholder({ area, title, description }: PortalPlaceholderProps) {
  return (
    <main className="min-h-dvh bg-[#f6f8ff] px-6 py-16 text-[#10152e]">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/80 bg-white/70 p-8 shadow-xl shadow-indigo-100/40 backdrop-blur-xl">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-indigo-600">{area}</p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-3 max-w-2xl text-slate-600">{description}</p>
        <p className="mt-8 rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/60 p-4 text-sm text-indigo-900">
          Route scaffold only. Connect this screen to the documented CLARIVO API before presenting live project data.
        </p>
      </div>
    </main>
  );
}
