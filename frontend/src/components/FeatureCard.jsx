export function FeatureGroup({ title, kicker, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white/70 backdrop-blur shadow-glass overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 bg-white/40">
        {kicker && <div className="text-[11px] tracking-[0.14em] uppercase font-semibold text-slate-500">{kicker}</div>}
        <div className="text-sm font-semibold text-slate-900">{title}</div>
      </div>
      <div className="p-3 grid grid-cols-2 gap-3">{children}</div>
    </div>
  );
}
export function FeatureItem({ label, value, sub }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
      <div className="text-[11px] tracking-wide uppercase font-medium text-slate-500 leading-none">{label}</div>
      <div className="text-sm font-semibold text-slate-900 mt-1.5 leading-none">{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-1 leading-none">{sub}</div>}
    </div>
  );
}
