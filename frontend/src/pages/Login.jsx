import { useState, useEffect } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { Shield, Lock, Mail, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export default function Login() {
  const { authenticated, loading, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("investigator@muleguard.local");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  // If already authenticated, redirect to dashboard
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
      // Generic handling: show API message if 400/401 else generic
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

  if (loading) return <div className="min-h-screen bg-[#020617] flex items-center justify-center p-6 text-sm text-slate-400">Checking authentication…</div>;

  return (
    <div className="min-h-screen bg-[#020617] flex flex-col items-center justify-center p-4">
      {/* Branding */}
      <div className="flex flex-col items-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-900/30">
          <Shield size={24} className="text-white" />
        </div>
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">MuleGuard</h1>
          <p className="text-sm text-slate-400">Investigation Console</p>
          <p className="text-xs text-slate-500 mt-1">AI-assisted mule-account detection — Investigator Access</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="w-full max-w-[360px] rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-xl space-y-5">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2"><Lock size={14} /> Investigator Login</h2>
          <p className="text-xs text-slate-500">Authenticate to access dashboard, investigations, and graph.</p>
        </div>

        {err && (
          <div className="flex gap-2 items-start rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2.5 text-xs text-red-300">
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{err}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="email" className="text-xs font-medium tracking-widest uppercase text-slate-400">Email</label>
            <div className="relative">
              <Mail size={14} className="absolute left-3 top-2.5 text-slate-500" />
              <input
                id="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="investigator@muleguard.local"
                className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="password" className="text-xs font-medium tracking-widest uppercase text-slate-400">Password</label>
            <div className="relative">
              <Lock size={14} className="absolute left-3 top-2.5 text-slate-500" />
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white transition shadow-lg shadow-indigo-900/20 flex items-center justify-center gap-2"
        >
          {busy ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Signing in…
            </>
          ) : (
            "Sign In"
          )}
        </button>

        <div className="text-[11px] leading-relaxed text-slate-500 text-center border-t border-slate-800 pt-4">
          <div>Dev seed: <span className="font-mono text-slate-400">investigator@muleguard.local</span></div>
          <div>Password from <code className="text-slate-400">SEED_INVESTIGATOR_PASSWORD</code> (default <span className="font-mono">MuleGuard123!</span>)</div>
          <div className="mt-1">Anomaly ≠ fraud · MuleGuard is triage aid</div>
        </div>
      </form>

      <div className="mt-6 text-xs text-slate-600 text-center max-w-[360px]">
        Protected investigator console. Unauthenticated API access will be rejected with <code className="text-slate-500">401 Unauthorized</code>.
      </div>
    </div>
  );
}
