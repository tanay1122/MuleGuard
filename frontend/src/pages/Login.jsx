import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { Shield, Lock, Mail, AlertCircle, Activity, Network, Eye } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export default function Login() {
  const { authenticated, loading, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("investigator@muleguard.local");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!loading && authenticated) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr(null);
    if (!email.trim() || !password) {
      setErr("Email and password are required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErr("Please enter a valid email address.");
      return;
    }
    setBusy(true);
    try {
      await login(email.trim(), password);
      nav("/", { replace: true });
    } catch (e) {
      const msg = e.body?.error || e.message;
      if (e.status === 400 || e.status === 401) {
        setErr(msg);
      } else if (e.message === "Failed to fetch") {
        setErr("Unable to connect to MuleGuard API. Is the backend running on http://localhost:4000?");
      } else {
        setErr(msg || "Login failed. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="min-h-screen bg-[#f6f8fc] flex items-center justify-center p-6 text-sm text-slate-500">Checking authentication…</div>;

  return (
    <div className="min-h-screen bg-[#f6f8fc] flex flex-col">
      <div className="border-b border-slate-200 bg-white/70 backdrop-blur">
        <div className="max-w-[1200px] mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow"><Shield size={16} className="text-white" /></div>
            <span className="font-bold tracking-tight text-slate-900">MuleGuard</span>
            <span className="hidden sm:inline text-xs tracking-widest uppercase font-semibold text-slate-500">Investigation Console</span>
          </div>
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Secure investigator access
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-4 md:p-8">
        <div className="w-full max-w-[960px] grid md:grid-cols-[1.1fr_0.9fr] gap-6 md:gap-8 items-center">
          <div className="hidden md:block space-y-6 pr-4">
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] tracking-[0.14em] uppercase font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-full px-3 py-1">
                <Activity size={12} /> AI-assisted triage
              </div>
              <h1 className="text-[28px] font-bold tracking-tight text-slate-900 leading-tight mt-4">Financial crime investigation, accelerated.</h1>
              <p className="text-sm leading-relaxed text-slate-500 mt-3">
                MuleGuard surfaces anomalous accounts using Isolation Forest, explainable rules and graph intelligence — then lets analysts investigate, trace and decide.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass p-3">
                <div className="w-7 h-7 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600"><Eye size={14} /></div>
                <div className="text-xs font-semibold text-slate-900 mt-2">Triage</div>
                <div className="text-xs text-slate-500">Risk scoring 0-100</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass p-3">
                <div className="w-7 h-7 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600"><AlertCircle size={14} /></div>
                <div className="text-xs font-semibold text-slate-900 mt-2">Explain</div>
                <div className="text-xs text-slate-500">Why flagged?</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass p-3">
                <div className="w-7 h-7 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600"><Network size={14} /></div>
                <div className="text-xs font-semibold text-slate-900 mt-2">Trace</div>
                <div className="text-xs text-slate-500">Network intelligence</div>
              </div>
            </div>
          </div>

          <div className="w-full max-w-[420px] mx-auto md:mx-0">
            <div className="md:hidden flex flex-col items-center gap-3 mb-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow"><Shield size={24} className="text-white" /></div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">MuleGuard</h1>
                <p className="text-sm text-slate-500">Investigation Console</p>
              </div>
            </div>

            <form onSubmit={onSubmit} className="rounded-2xl border border-slate-200 bg-white/85 backdrop-blur shadow-elevated p-6 space-y-5">
              <div className="space-y-1">
                <h2 className="text-sm font-bold tracking-tight text-slate-900 flex items-center gap-2"><Lock size={14} className="text-indigo-500" /> Investigator Login</h2>
                <p className="text-xs leading-relaxed text-slate-500">Authenticate to access dashboard and investigations. JWT-secured.</p>
              </div>

              {err && (
                <div className="flex gap-2 items-start rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-xs text-red-700">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  <span>{err}</span>
                </div>
              )}

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="email" className="text-xs font-semibold tracking-widest uppercase text-slate-500">Email</label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="email"
                      type="email"
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="investigator@muleguard.local"
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 transition"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="password" className="text-xs font-semibold tracking-widest uppercase text-slate-500">Password</label>
                  <div className="relative">
                    <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 transition"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-semibold text-white transition shadow flex items-center justify-center gap-2"
              >
                {busy ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Authenticating…
                  </>
                ) : (
                  "Sign In →"
                )}
              </button>

              <div className="text-[11px] leading-relaxed text-slate-500 text-center border-t border-slate-100 pt-4 space-y-1">
                <div>Dev seed: <span className="font-mono text-slate-700">investigator@muleguard.local</span></div>
                <div className="flex items-center justify-center gap-1.5 mt-2 text-slate-500"><Shield size={11} /> Anomaly ≠ fraud · Human decides</div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
