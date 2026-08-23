import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { getAccount, getTransactions, getConnected } from "../api/accounts.js";
import RiskGauge from "../components/RiskGauge.jsx";
import ExplanationPanel from "../components/ExplanationPanel.jsx";
import TransactionTable from "../components/TransactionTable.jsx";
import ConnectedAccounts from "../components/ConnectedAccounts.jsx";
import { Network, ArrowLeft } from "lucide-react";

function signalLevel(score) {
  if (score >= 70) return { label: "High", tone: "bg-red-50 border-red-200 text-red-700" };
  if (score >= 40) return { label: "Medium", tone: "bg-amber-50 border-amber-200 text-amber-700" };
  if (score >= 15) return { label: "Low", tone: "bg-slate-100 border-slate-200 text-slate-600" };
  return { label: "Low", tone: "bg-slate-100 border-slate-200 text-slate-500" };
}

export default function AccountDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [tx, setTx] = useState({ data: [], pagination: { total: 0 } });
  const [txPage, setTxPage] = useState(0);
  const [txOrder, setTxOrder] = useState("desc");
  const [connected, setConnected] = useState([]);
  const [showRiskDetails, setShowRiskDetails] = useState(false);
  const [showFeatures, setShowFeatures] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      try {
        const [res, t, c] = await Promise.all([
          getAccount(id),
          getTransactions(id, { limit: 10, offset: 0, order: txOrder }),
          getConnected(id),
        ]);
        if (cancelled) return;
        setData(res.data);
        setTx(t);
        setConnected(c.data.connected);
      } catch (e) {
        if (cancelled) return;
        const msg = e.status === 404 ? e.message : e.message === "Failed to fetch" ? "Unable to connect to MuleGuard API. Is the backend running on http://localhost:4000?" : e.message;
        setErr(msg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const loadTx = async (off, order = txOrder) => {
    const t = await getTransactions(id, { limit: 10, offset: off, order });
    setTx(t);
    setTxPage(off);
  };
  const setOrderAndReload = async (newOrder) => {
    setTxOrder(newOrder);
    const t = await getTransactions(id, { limit: 10, offset: 0, order: newOrder });
    setTx(t);
    setTxPage(0);
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6 animate-pulse max-w-[1100px] mx-auto">
        <div className="h-6 bg-slate-200 rounded w-1/3" />
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="h-48 bg-slate-200 rounded-2xl" />
          <div className="lg:col-span-2 h-48 bg-slate-200 rounded-2xl" />
        </div>
        <div className="h-64 bg-slate-200 rounded-2xl" />
      </div>
    );
  }
  if (err) {
    return (
      <div className="p-6 max-w-[1100px] mx-auto">
        <div className="rounded-2xl border border-red-200 bg-red-50/60 p-6">
          <div className="text-sm font-semibold text-red-900">Unable to load investigation</div>
          <div className="text-sm text-red-700/80 mt-1">{err}</div>
          <div className="flex gap-2 mt-4">
            <button onClick={() => nav(-1)} className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm">Go back</button>
            <button onClick={() => window.location.reload()} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-sm">Retry</button>
          </div>
        </div>
      </div>
    );
  }
  if (!data) return <div className="p-6 text-sm">Not found</div>;

  const { account, risk, features } = data;
  const levelTone = {
    CRITICAL: "bg-red-50 border-red-200 text-red-700",
    HIGH: "bg-orange-50 border-orange-200 text-orange-700",
    MEDIUM: "bg-amber-50 border-amber-200 text-amber-700",
    LOW: "bg-slate-100 border-slate-200 text-slate-600",
  };

  const behavioral = signalLevel(risk.rule_score);
  const network = signalLevel(risk.graph_score);
  const activity = signalLevel(risk.ml_score);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1100px] mx-auto">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/" className="hover:text-slate-700">Dashboard</Link>
        <span className="text-slate-300">/</span>
        <Link to="/accounts" className="hover:text-slate-700">Risk Queue</Link>
        <span className="text-slate-300">/</span>
        <span className="text-slate-700 font-mono">{account.id}</span>
      </div>

      {/* Clean header */}
      <div>
        <div className="text-xs tracking-widest uppercase font-semibold text-slate-500">Account Investigation</div>
        <div className="mt-2 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-slate-900 leading-none">{account.id}</h1>
            <p className="text-sm text-slate-500 mt-1">Account under investigation · {account.type}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-2 px-3 py-2 rounded-full border text-xs font-bold tracking-widest ${levelTone[risk.risk_level] || levelTone.LOW}`}>
              <span className={`w-2 h-2 rounded-full ${risk.risk_level === "CRITICAL" ? "bg-red-500" : risk.risk_level === "HIGH" ? "bg-orange-500" : risk.risk_level === "MEDIUM" ? "bg-amber-400" : "bg-slate-400"}`} />
              {risk.risk_level}
            </span>
            <Link to={`/graph/${account.id}`} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium shadow-sm">
              <Network size={14} /> View Network
            </Link>
          </div>
        </div>
      </div>

      {/* Main grid: Risk + Why */}
      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <RiskGauge score={risk.final_score} level={risk.risk_level} />

          {/* Simplified risk signals */}
          <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass p-4">
            <div className="text-sm font-semibold text-slate-900">Risk Signals</div>
            <p className="text-xs text-slate-500 mt-1">Simplified assessment for the investigator</p>
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-sm text-slate-700">Behavior</span>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${behavioral.tone}`}>{behavioral.label}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-sm text-slate-700">Network</span>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${network.tone}`}>{network.label}</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-sm text-slate-700">Activity</span>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${activity.tone}`}>{activity.label}</span>
              </div>
            </div>
            <button onClick={() => setShowRiskDetails(!showRiskDetails)} className="mt-3 text-xs font-medium text-indigo-600 hover:text-indigo-700">
              {showRiskDetails ? "Hide details" : "View risk details"}
            </button>
            {showRiskDetails && (
              <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <div className="flex justify-between text-xs"><span className="text-slate-600">Anomaly score</span><span className="font-mono font-medium text-slate-900">{risk.ml_score?.toFixed(1)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-600">Behavioral score</span><span className="font-mono font-medium text-slate-900">{risk.rule_score?.toFixed(1)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-600">Network score</span><span className="font-mono font-medium text-slate-900">{risk.graph_score?.toFixed(1)}</span></div>
                <div className="flex justify-between text-xs font-semibold border-t border-slate-200 pt-2"><span>Final</span><span className="font-mono">{risk.final_score?.toFixed(1)} / 100</span></div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-3">
          <ExplanationPanel reasons={risk.reasons} />
        </div>
      </div>

      {/* Evidence actions */}
      <div className="flex flex-wrap gap-2">
        <Link to={`/graph/${account.id}`} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium">View Network</Link>
        <a href="#transactions" className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium">View Transactions</a>
        <button onClick={() => nav(`/graph/${id}`)} className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium">Trace Money</button>
      </div>

      {/* Advanced details disclosure */}
      <div className="rounded-2xl border border-slate-200 bg-white/60 backdrop-blur shadow-glass overflow-hidden">
        <button onClick={() => setShowFeatures(!showFeatures)} className="w-full px-5 py-3 flex items-center justify-between text-left hover:bg-white/60 transition">
          <span className="text-sm font-semibold text-slate-900">Technical details</span>
          <span className="text-xs font-medium text-indigo-600">{showFeatures ? "Hide" : "Show"} 14 behavioral features</span>
        </button>
        {showFeatures && features && (
          <div className="px-5 pb-5 grid md:grid-cols-3 gap-3 border-t border-slate-200 pt-4 bg-white/40">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Volume</div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Total in</span><span className="font-mono text-slate-900">{features.total_in?.toLocaleString?.() || features.total_in}</span></div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Total out</span><span className="font-mono text-slate-900">{features.total_out?.toLocaleString?.() || features.total_out}</span></div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Tx count</span><span className="font-mono text-slate-900">{features.tx_count}</span></div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Network</div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Unique senders</span><span className="font-mono text-slate-900">{features.unique_senders}</span></div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Unique receivers</span><span className="font-mono text-slate-900">{features.unique_receivers}</span></div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Fan-in / out</span><span className="font-mono text-slate-900">{Number(features.fan_in_score).toFixed(2)} / {Number(features.fan_out_score).toFixed(2)}</span></div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Activity</div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Velocity</span><span className="font-mono text-slate-900">{Number(features.velocity_per_hour).toFixed(2)}/h</span></div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Duration</span><span className="font-mono text-slate-900">{Number(features.activity_duration_hours).toFixed(1)}h</span></div>
              <div className="text-xs flex justify-between"><span className="text-slate-500">Max amount</span><span className="font-mono text-slate-900">{features.max_amount}</span></div>
            </div>
          </div>
        )}
      </div>

      {/* Transactions */}
      <div id="transactions" className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass overflow-hidden">
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Transactions</h2>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl overflow-hidden border border-slate-200">
              <button onClick={() => setOrderAndReload("desc")} className={`px-3 py-1.5 text-xs font-medium ${txOrder === "desc" ? "bg-indigo-600 text-white" : "bg-white text-slate-600"}`}>Newest</button>
              <button onClick={() => setOrderAndReload("asc")} className={`px-3 py-1.5 text-xs font-medium ${txOrder === "asc" ? "bg-indigo-600 text-white" : "bg-white text-slate-600"}`}>Oldest</button>
            </div>
            <span className="text-xs text-slate-500">{tx.pagination.total} total</span>
          </div>
        </div>
        <TransactionTable data={tx.data} selectedId={account.id} />
        <div className="flex items-center justify-between px-5 py-3 bg-slate-50/60 border-t border-slate-200">
          <button disabled={txPage === 0} onClick={() => loadTx(Math.max(0, txPage - 10))} className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-30">← Prev</button>
          <span className="text-xs text-slate-500">{txPage + 1}–{Math.min(txPage + 10, tx.pagination.total)} of {tx.pagination.total}</span>
          <button disabled={txPage + 10 >= tx.pagination.total} onClick={() => loadTx(txPage + 10)} className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-30">Next →</button>
        </div>
      </div>

      {/* Connected */}
      <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Connected Accounts</h2>
          <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600">{connected.length}</span>
        </div>
        <ConnectedAccounts data={connected} />
      </div>

      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-indigo-900">Continue in network view</div>
          <div className="text-xs text-indigo-700/80">Explore money flow and trace paths across accounts.</div>
        </div>
        <Link to={`/graph/${account.id}`} className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium">
          Open Graph <ArrowLeft className="rotate-180" size={14} />
        </Link>
      </div>
    </div>
  );
}
