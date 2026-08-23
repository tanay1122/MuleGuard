export function Card({ children, className = "", padding = true, variant = "default", ...props }) {
  const variants = {
    default: "bg-white/75 backdrop-blur border-slate-200/70 shadow-glass",
    elevated: "bg-white/80 backdrop-blur border-slate-200/70 shadow-elevated",
    subtle: "bg-white/60 backdrop-blur border-slate-200/60 shadow-glass",
    panel: "bg-white border-slate-200 shadow-card",
  };
  return (
    <div className={`rounded-2xl border ${variants[variant] || variants.default} ${padding ? "p-4" : ""} ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, icon: Icon, kicker }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-3">
      <div className="min-w-0">
        {kicker && <div className="text-[11px] tracking-[0.14em] uppercase font-semibold text-slate-500 mb-1">{kicker}</div>}
        <div className="flex items-center gap-2">
          {Icon && <span className="w-7 h-7 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-500"><Icon size={14} /></span>}
          <h3 className="text-sm font-semibold tracking-tight text-slate-900">{title}</h3>
        </div>
        {subtitle && <p className="text-xs text-slate-500 mt-1 leading-relaxed">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardDivider() {
  return <div className="border-t border-slate-200 my-3 -mx-4" />;
}
