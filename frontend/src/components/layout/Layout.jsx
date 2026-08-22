import { NavLink, useNavigate } from "react-router-dom";
import { Shield, LayoutDashboard, Users, Search, LogOut } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";

export default function Layout({ children }) {
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const onSearch = (e) => {
    e.preventDefault();
    if (q.trim()) nav(`/accounts/${q.trim().toUpperCase()}`);
  };
  const handleLogout = async () => {
    await logout();
    nav("/login", { replace: true });
  };
  const linkCls = ({ isActive }) =>
    `flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition ${isActive ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/60"}`;
  return (
    <div className="min-h-screen bg-[#020617] text-slate-200 flex flex-col">
      <header className="h-14 border-b border-slate-800 bg-slate-950/80 backdrop-blur flex items-center justify-between px-4 sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-indigo-600 flex items-center justify-center"><Shield size={16} className="text-white" /></div>
          <span className="font-semibold tracking-tight">MuleGuard</span>
          <span className="text-xs text-slate-500 hidden sm:inline">Investigation Console</span>
        </div>
        <div className="flex items-center gap-3">
          <form onSubmit={onSearch} className="flex items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-2.5 text-slate-500" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Go to account (e.g. M0003)" className="pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-md text-sm w-64 focus:outline-none focus:border-indigo-600 placeholder:text-slate-500" />
            </div>
          </form>
          {user && (
            <div className="hidden sm:flex items-center gap-2 text-xs">
              <div className="text-right leading-tight">
                <div className="text-slate-200 font-medium">{user.name || user.email}</div>
                <div className="text-slate-500 text-[11px]">{user.role} · {user.email}</div>
              </div>
              <button onClick={handleLogout} title="Sign out" className="ml-1 p-1.5 rounded bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white transition">
                <LogOut size={14} />
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="flex flex-1">
        <aside className="w-56 border-r border-slate-800 bg-slate-950 hidden md:flex flex-col p-3 gap-1">
          <NavLink to="/" className={linkCls}><LayoutDashboard size={16} /> Dashboard</NavLink>
          <NavLink to="/accounts" className={linkCls}><Users size={16} /> Accounts</NavLink>
          {user && (
            <div className="mt-2 px-3 py-2 rounded bg-slate-900 border border-slate-800">
              <div className="text-xs font-medium text-slate-200 truncate">{user.name}</div>
              <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
              <div className="text-[11px] font-mono text-indigo-400">{user.role}</div>
            </div>
          )}
          <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 md:hidden">
            <LogOut size={16} /> Sign out
          </button>
          <div className="mt-auto pt-4 border-t border-slate-800 text-xs text-slate-500">
            <div>ML + Rules + Graph</div>
            <div className="text-[11px]">Anomaly ≠ fraud</div>
          </div>
        </aside>
        <main className="flex-1 min-w-0 bg-[#020617]">{children}</main>
      </div>
    </div>
  );
}
