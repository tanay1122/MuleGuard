import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users, AlertTriangle, Shield, ArrowRight } from "lucide-react";
import { getStats } from "../api/stats.js";
import AccountTable from "../components/AccountTable.jsx";

const RISK_META = {
  CRITICAL: { bg: "bg-red-500", text: "text-red-600", label: "Critical" },
  HIGH: { bg: "bg-orange-500", text: "text-orange-600", label: "High" },
  MEDIUM: { bg: "bg-amber-400", text: "text-amber-600", label: "Medium" },
  LOW: { bg: "bg-slate-400", text: "text-slate-500", label: "Low" },
};

function Stat({ label, value, hint, icon: Icon }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass p-5">
      <div className="flex items-start justify-between">
        <div className="text-xs tracking-widest uppercase font-semibold text-slate-500">{label}</div>
        {Icon && <span className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-500"><Icon size={14} /></span>}
      </div>
      <div className="mt-3 text-[30px] font-bold tracking-tight leading-none text-slate-900">{value}</div>
      {hint && <div className="text-xs text-slate-500 mt-1.5">{hint}</div>}
    </div>
  );
}

function RiskDistribution({ distribution, total }) {
  const order = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
  const max = Math.max(...order.map((k) => distribution[k] || 0), 1);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-900">Risk Distribution</h2>
        <p className="text-xs text-slate-500 mt-1">Accounts by risk tier</p>
      </div>
      <div className="p-5 space-y-4">
        {order.map((lvl) => {
          const v = distribution[lvl] || 0;
          const pct = total ? (v / total) * 100 : 0;
          const meta = RISK_META[lvl];
          const width = (v / max) * 100;
          return (
            <div key={lvl} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${meta.bg}`} />
                  <span className={`text-xs font-semibold tracking-wide ${meta.text}`}>{lvl}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">{v}</span>
                  <span className="text-xs text-slate-500">{pct.toFixed(1)}%</span>
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full ${meta.bg} transition-all`} style={{ width: `${width}%` }} />
              </div>
            </div>
          );
        })}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500">Total</span>
          <span className="font-semibold text-slate-900">{total} accounts</span>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getStats();
        if (!cancelled) setData(res.data);
      } catch (e) {
        if (!cancelled) setErr(e.status === 0 || e.message === "Failed to fetch" ? "Unable to connect to MuleGuard API." : e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <div className="p-6 space-y-6 animate-pulse max-w-[1200px] mx-auto">
        <div className="h-8 w-64 bg-slate-200 rounded" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="h-28 bg-white rounded-2xl border border-slate-200" />
          <div className="h-28 bg-white rounded-2xl border border-slate-200" />
          <div className="h-28 bg-white rounded-2xl border border-slate-200" />
          <div className="h-28 bg-white rounded-2xl border border-slate-200" />
        </div>
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-96 bg-white rounded-2xl border border-slate-200" />
          <div className="h-96 bg-white rounded-2xl border border-slate-200" />
        </div>
      </div>
    );
  }

  if (err) {
    return (
      <div className="p-6 max-w-[1200px] mx-auto">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
          <div className="text-sm font-semibold text-red-900">Unable to load dashboard</div>
          <div className="text-sm text-red-700/80 mt-1">{err}</div>
          <button onClick={() => window.location.reload()} className="mt-3 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-medium">Retry</button>
        </div>
      </div>
    );
  }

  const dist = data.risk_distribution;
  const total = data.total_accounts;
  const critical = dist.CRITICAL || 0;
  const high = dist.HIGH || 0;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1200px] mx-auto">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-slate-900 leading-none">Dashboard</h1>
        <p className="text-sm text-slate-500 mt-1">Overview of accounts and risk across the investigation platform</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Accounts" value={total} hint="Monitored" icon={Users} />
        <Stat label="Critical" value={critical} hint="Immediate attention" icon={AlertTriangle} />
        <Stat label="High Risk" value={high} hint="Requires review" icon={Shield} />
        <Stat label="Review Queue" value={critical + high} hint="Critical + High" icon={Shield} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Top Risky Accounts</h2>
            <Link to="/accounts" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">View all <ArrowRight size={12} className="inline" /></Link>
          </div>
          <div className="flex-1">
            <AccountTable data={data.top_risk_accounts} />
          </div>
        </div>

        <RiskDistribution distribution={dist} total={total} />
      </div>
    </div>
  );
}
