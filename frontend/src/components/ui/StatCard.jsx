export function StatCard({ label, value, hint, icon: Icon, tone = "slate", trend, className = "" }) {
  const toneMap = {
    slate: "border-slate-200 bg-white/75",
    indigo: "border-indigo-200 bg-indigo-50/60",
    emerald: "border-emerald-200 bg-emerald-50/60",
    amber: "border-amber-200 bg-amber-50/60",
    orange: "border-orange-200 bg-orange-50/60",
    red: "border-red-200 bg-red-50/60",
  };
  return (
    <div className={`rounded-2xl border backdrop-blur p-4 shadow-glass ${toneMap[tone] || toneMap.slate} ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] tracking-[0.12em] uppercase font-semibold text-slate-500">{label}</div>
        {Icon && <span className="w-7 h-7 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400"><Icon size={13} /></span>}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-[26px] font-bold tracking-tight text-slate-900 leading-none">{value}</span>
        {trend && <span className="text-xs font-medium text-emerald-600">{trend}</span>}
      </div>
      {hint && <div className="text-xs text-slate-500 mt-1 leading-relaxed">{hint}</div>}
    </div>
  );
}

export function MetricGrid({ children, className = "" }) {
  return <div className={`grid grid-cols-2 lg:grid-cols-4 gap-3 ${className}`}>{children}</div>;
}
