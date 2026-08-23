export function PageHeader({ kicker, title, description, actions, breadcrumb }) {
  return (
    <div className="space-y-3">
      {breadcrumb && <div className="text-xs text-slate-500 flex items-center gap-1.5">{breadcrumb}</div>}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {kicker && <div className="text-[11px] tracking-[0.16em] uppercase font-semibold text-slate-500 mb-1">{kicker}</div>}
          <h1 className="text-[24px] md:text-[28px] font-bold tracking-tight text-slate-900 leading-none">{title}</h1>
          {description && <p className="text-sm text-slate-500 mt-2 leading-relaxed max-w-2xl">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>
    </div>
  );
}

export function SectionHeader({ kicker, title, description, action }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        {kicker && <div className="text-[11px] tracking-[0.14em] uppercase font-semibold text-slate-500">{kicker}</div>}
        <h2 className="text-sm font-semibold text-slate-900 mt-0.5" style={{ letterSpacing: "-0.01em" }}>{title}</h2>
        {description && <p className="text-xs text-slate-500 mt-1 leading-relaxed">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Breadcrumb({ items }) {
  return (
    <nav className="flex items-center gap-1.5 text-xs text-slate-500">
      {items.map((it, idx) => (
        <span key={idx} className="flex items-center gap-1.5">
          {idx > 0 && <span className="text-slate-300">/</span>}
          <span className={idx === items.length - 1 ? "text-slate-700 font-medium" : "hover:text-slate-700 transition"}>{it}</span>
        </span>
      ))}
    </nav>
  );
}
