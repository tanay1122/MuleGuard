import { useNavigate } from "react-router-dom";

function LevelBadge({ level }) {
  const map = {
    LOW: "text-slate-600 bg-slate-100 border-slate-200",
    MEDIUM: "text-amber-700 bg-amber-50 border-amber-200",
    HIGH: "text-orange-700 bg-orange-50 border-orange-200",
    CRITICAL: "text-red-700 bg-red-50 border-red-200",
  };
  const dot = {
    LOW: "bg-slate-400",
    MEDIUM: "bg-amber-400",
    HIGH: "bg-orange-500",
    CRITICAL: "bg-red-500",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold tracking-wide ${map[level] || map.LOW}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot[level] || dot.LOW}`} />
      {level || "UNKNOWN"}
    </span>
  );
}

function fmtScore(n) {
  if (n == null) return "-";
  return Number(n).toFixed(1);
}

export default function AccountTable({ data }) {
  const nav = useNavigate();
  if (!data || data.length === 0) {
    return (
      <div className="p-10 text-center">
        <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-400 mb-3">—</div>
        <div className="text-sm font-medium text-slate-700">No accounts found</div>
        <div className="text-xs text-slate-500 mt-1">No accounts match current filters.</div>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-50/70 text-slate-500 text-xs uppercase tracking-widest border-b border-slate-200">
            <th className="px-4 py-3 text-left font-semibold">Account</th>
            <th className="px-3 py-3 text-left font-semibold">Risk</th>
            <th className="px-3 py-3 text-right font-semibold">Score</th>
            <th className="px-3 py-3 text-left font-semibold hidden lg:table-cell">Activity</th>
            <th className="px-3 py-3 text-right font-semibold"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white/60">
          {data.map((r) => (
            <tr key={r.account_id} onClick={() => nav(`/accounts/${r.account_id}`)} className="hover:bg-white/90 cursor-pointer transition">
              <td className="px-4 py-3.5">
                <div className="font-mono font-semibold text-slate-900 leading-none">{r.account_id}</div>
                <div className="text-xs text-slate-500 leading-none mt-1 truncate max-w-[180px]">{r.reasons?.[0]?.split("(")[0]?.slice(0, 42) || "—"}</div>
              </td>
              <td className="px-3 py-3.5">
                <LevelBadge level={r.risk_level} />
              </td>
              <td className="px-3 py-3.5 text-right font-mono font-semibold text-slate-900">{fmtScore(r.final_score)}</td>
              <td className="px-3 py-3.5 hidden lg:table-cell">
                <span className="text-xs text-slate-600">{r.reasons?.[0] ? "Flagged" : "—"}</span>
              </td>
              <td className="px-3 py-3.5 text-right">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700">Investigate →</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
