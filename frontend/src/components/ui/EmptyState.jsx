export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center rounded-2xl border border-dashed border-slate-200 bg-white/50">
      {Icon && (
        <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
          <Icon size={18} />
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Unable to load", description, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center rounded-2xl border border-red-200 bg-red-50/60">
      <div className="w-10 h-10 rounded-xl bg-white border border-red-200 flex items-center justify-center text-red-500 mb-3">!</div>
      <h3 className="text-sm font-semibold text-red-900">{title}</h3>
      {description && <p className="text-xs text-red-700/80 mt-1 max-w-sm leading-relaxed">{description}</p>}
      {onRetry && (
        <button onClick={onRetry} className="mt-4 px-4 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium border border-slate-200">
          Retry
        </button>
      )}
    </div>
  );
}

export function InlineError({ message }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs px-3 py-2">{message}</div>;
}
