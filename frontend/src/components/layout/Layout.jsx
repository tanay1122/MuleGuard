import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { Shield, LayoutDashboard, Users, Network, Search, LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";

function NavItem({ to, icon: Icon, label, end }) {
  const loc = useLocation();
  const dashboardActive = to === "/" && (loc.pathname === "/" || loc.pathname === "/dashboard");
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => {
        const active = dashboardActive ? true : isActive;
        return `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
          active
            ? "bg-indigo-600 text-white shadow-md shadow-indigo-200"
            : "text-slate-600 hover:text-slate-900 hover:bg-white/70 hover:shadow-sm"
        }`;
      }}
    >
      <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-white/60 border border-slate-200/60">
        <Icon size={15} />
      </span>
      {label}
    </NavLink>
  );
}

function NavSection({ title, children }) {
  return (
    <div className="space-y-2">
      <div className="px-3 text-[11px] tracking-[0.14em] uppercase font-semibold text-slate-400">{title}</div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

export default function Layout({ children }) {
  const [q, setQ] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  const { user, logout } = useAuth();

  const onSearch = (e) => {
    e.preventDefault();
    if (q.trim()) {
      nav(`/accounts/${q.trim().toUpperCase()}`);
      setMobileOpen(false);
    }
  };
  const handleLogout = async () => {
    await logout();
    nav("/login", { replace: true });
  };

  const pageMeta = (() => {
    const p = loc.pathname;
    if (p === "/" || p === "/dashboard") return { title: "Dashboard" };
    if (p === "/accounts") return { title: "Risk Queue" };
    if (p.startsWith("/accounts/")) return { title: "Account Investigation" };
    if (p.startsWith("/graph/")) return { title: "Graph Investigation" };
    return { title: "Investigation Console" };
  })();

  const SidebarContent = () => (
    <>
      <div className="px-4 pt-6 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-md shadow-indigo-200 shrink-0">
            <Shield size={18} className="text-white" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-bold tracking-tight text-slate-900 leading-none">MuleGuard</div>
            <div className="text-xs text-slate-500 leading-none mt-1">Investigation Console</div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 space-y-6 pb-4">
        <NavSection title="Overview">
          <NavItem to="/" end icon={LayoutDashboard} label="Dashboard" />
        </NavSection>

        <NavSection title="Detection">
          <NavItem to="/accounts" icon={Users} label="Risk Queue" />
        </NavSection>

        <NavSection title="Investigation">
          {/* Minimal hint - opens from account, not a separate page */}
          <div className="mx-1 rounded-xl bg-white/60 border border-slate-200/70 px-3 py-3 backdrop-blur">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Network size={14} className="text-indigo-500" /> Network
            </div>
            <p className="text-xs text-slate-500 leading-relaxed mt-1">Open from any account investigation to explore graph and trace money flow.</p>
          </div>
        </NavSection>
      </div>

      <div className="p-3 mt-auto border-t border-slate-200/70">
        {user && (
          <div className="rounded-xl bg-white/70 border border-slate-200/70 p-3 mb-3 backdrop-blur">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                {(user.name || user.email || "I").slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 truncate leading-none">{user.name || "Investigator"}</div>
                <div className="text-xs text-slate-500 truncate leading-none mt-1">{user.email}</div>
                <div className="text-[11px] font-medium text-indigo-600 mt-1">{user.role}</div>
              </div>
            </div>
          </div>
        )}
        <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium transition">
          <LogOut size={14} /> Logout
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#f6f8fc] flex flex-col">
      {/* Top bar - light glass */}
      <header className="h-[64px] sticky top-0 z-40 bg-white/70 backdrop-blur-xl border-b border-slate-200/70">
        <div className="h-full flex items-center justify-between gap-4 px-4 md:px-6 max-w-[1600px] mx-auto w-full">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileOpen(!mobileOpen)} className="md:hidden p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900">
              {mobileOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
            <div className="md:hidden flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center"><Shield size={15} className="text-white" /></div>
              <span className="font-bold tracking-tight text-slate-900 text-sm">MuleGuard</span>
            </div>
            <h1 className="hidden md:block text-[15px] font-semibold tracking-tight text-slate-900">{pageMeta.title}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <form onSubmit={onSearch} className="hidden sm:flex items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search account…"
                  className="pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-sm w-[240px] focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 placeholder:text-slate-400 transition"
                />
              </div>
            </form>

            {user && (
              <div className="hidden sm:flex items-center gap-3 pl-3 border-l border-slate-200">
                <div className="text-right leading-tight hidden lg:block">
                  <div className="text-xs font-semibold text-slate-900">{user.name || user.email}</div>
                  <div className="text-xs text-slate-500">Investigator</div>
                </div>
                <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-xs font-bold text-white">
                  {(user.name || user.email || "I").slice(0, 1).toUpperCase()}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 max-w-[1600px] mx-auto w-full">
        <aside className="w-[260px] shrink-0 hidden md:flex flex-col sticky top-[64px] h-[calc(100vh-64px)] bg-white/60 backdrop-blur-xl border-r border-slate-200/60">
          <SidebarContent />
        </aside>

        {mobileOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <div className="w-[280px] bg-white border-r border-slate-200 flex flex-col h-full overflow-y-auto">
              <SidebarContent />
            </div>
            <div className="flex-1 bg-slate-900/20 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          </div>
        )}

        <main className="flex-1 min-w-0 bg-transparent">{children}</main>
      </div>
    </div>
  );
}
