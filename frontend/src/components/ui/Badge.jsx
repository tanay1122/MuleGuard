const tones = {
  slate: "bg-slate-100 border-slate-200 text-slate-700",
  indigo: "bg-indigo-50 border-indigo-200 text-indigo-700",
  emerald: "bg-emerald-50 border-emerald-200 text-emerald-700",
  amber: "bg-amber-50 border-amber-200 text-amber-700",
  orange: "bg-orange-50 border-orange-200 text-orange-700",
  red: "bg-red-50 border-red-200 text-red-700",
};

export function Badge({ tone = "slate", size = "sm", children, className = "", dot, ...props }) {
  const pad = size === "lg" ? "px-2.5 py-1 text-xs" : size === "xs" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wide ${tones[tone]} ${pad} ${className}`} {...props}>
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

export function SeverityBadge({ level, size }) {
  const map = {
    LOW: { tone: "slate", dot: "bg-slate-400" },
    MEDIUM: { tone: "amber", dot: "bg-amber-400" },
    HIGH: { tone: "orange", dot: "bg-orange-500" },
    CRITICAL: { tone: "red", dot: "bg-red-500" },
  };
  const cfg = map[level] || map.LOW;
  return <Badge tone={cfg.tone} size={size} dot={cfg.dot}>{level || "UNKNOWN"}</Badge>;
}
