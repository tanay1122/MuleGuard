export default function RiskGauge({ score, level }) {
  const pct = Math.max(0, Math.min(100, Number(score) || 0));
  const color = level === "CRITICAL" ? "bg-red-500" : level === "HIGH" ? "bg-orange-500" : level === "MEDIUM" ? "bg-amber-400" : "bg-slate-400";
  const badge =
    level === "CRITICAL"
      ? "bg-red-50 border-red-200 text-red-700"
      : level === "HIGH"
        ? "bg-orange-50 border-orange-200 text-orange-700"
        : level === "MEDIUM"
          ? "bg-amber-50 border-amber-200 text-amber-700"
          : "bg-slate-100 border-slate-200 text-slate-600";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-widest uppercase text-slate-500">Risk Assessment</span>
        <span className={`text-xs font-bold tracking-widest px-2.5 py-1 rounded-full border ${badge}`}>{level}</span>
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="text-[34px] font-bold tracking-tight leading-none text-slate-900">{pct.toFixed(1)}</span>
        <span className="text-sm font-medium text-slate-400">/ 100</span>
      </div>
      <div className="mt-3 h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 text-xs text-slate-500">
        {level === "CRITICAL" ? "High priority investigation" : level === "HIGH" ? "Requires prompt review" : level === "MEDIUM" ? "Monitor closely" : "Low priority"}
      </div>
    </div>
  );
}
