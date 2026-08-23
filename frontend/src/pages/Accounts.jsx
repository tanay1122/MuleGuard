import { useEffect, useState } from "react";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { getAccounts } from "../api/accounts.js";
import AccountTable from "../components/AccountTable.jsx";

export default function Accounts() {
  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 20, offset: 0 });
  const [sort, setSort] = useState("risk");
  const [order, setOrder] = useState("desc");
  const [risk, setRisk] = useState("");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);

  const fetchData = async (off = 0) => {
    setLoading(true);
    setErr(null);
    try {
      const res = await getAccounts({ sort, order, risk_level: risk || undefined, q: search || undefined, limit: pagination.limit, offset: off });
      setData(res.data);
      setPagination((prev) => ({ ...prev, total: res.pagination.total, offset: off }));
    } catch (e) {
      const msg = e.message === "Failed to fetch" ? "Unable to connect to MuleGuard API." : e.message;
      setErr(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(0);
  }, [sort, order, risk, search]);

  const totalPages = Math.ceil(pagination.total / pagination.limit) || 1;
  const currentPage = Math.floor(pagination.offset / pagination.limit) + 1;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1200px] mx-auto">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Risk Queue</h1>
        <p className="text-sm text-slate-500 mt-1">All accounts requiring review · sorted by risk</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass p-3 flex flex-col lg:flex-row gap-3">
        <div className="flex-1 relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search by ID or name — e.g. M0003, C0073…"
            className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 transition"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
            <option value="risk">Sort: Risk</option>
            <option value="ml_score">Sort: Anomaly</option>
            <option value="rule_score">Sort: Behavior</option>
            <option value="graph_score">Sort: Network</option>
            <option value="account_id">Sort: ID</option>
          </select>
          <select value={order} onChange={(e) => setOrder(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
            <option value="desc">Desc</option>
            <option value="asc">Asc</option>
          </select>
          <select value={risk} onChange={(e) => setRisk(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
            <option value="">All levels</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100 animate-pulse">
            <div className="h-10 bg-slate-100" />
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex gap-3 p-4">
                <div className="h-4 w-20 bg-slate-200 rounded" />
                <div className="h-4 w-16 bg-slate-200 rounded" />
                <div className="h-4 w-12 bg-slate-200 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : err ? (
          <div className="p-8 text-center">
            <div className="text-sm font-semibold text-red-900">Unable to load</div>
            <div className="text-sm text-slate-600 mt-1">{err}</div>
            <button onClick={() => fetchData(pagination.offset)} className="mt-4 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm">Retry</button>
          </div>
        ) : (
          <AccountTable data={data} />
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/70 backdrop-blur px-4 py-3">
        <div className="flex items-center gap-2">
          <button disabled={pagination.offset === 0} onClick={() => fetchData(Math.max(0, pagination.offset - pagination.limit))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 disabled:opacity-30">
            <ChevronLeft size={14} /> Prev
          </button>
          <button disabled={pagination.offset + pagination.limit >= pagination.total} onClick={() => fetchData(pagination.offset + pagination.limit)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 disabled:opacity-30">
            Next <ChevronRight size={14} />
          </button>
        </div>
        <div className="text-xs text-slate-500">
          {pagination.total === 0 ? "0 of 0" : `${pagination.offset + 1}–${Math.min(pagination.offset + pagination.limit, pagination.total)} of ${pagination.total}`} · Page {currentPage} of {totalPages}
        </div>
      </div>
    </div>
  );
}
