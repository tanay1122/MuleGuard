import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api } from "../api/client.js";

const TOKEN_KEY = "muleguard_token";
const USER_KEY = "muleguard_user";

const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  const [loading, setLoading] = useState(true);

  // On mount: validate token via /auth/me if token exists
  useEffect(() => {
    let cancelled = false;
    async function validate() {
      const t = localStorage.getItem(TOKEN_KEY);
      if (!t) {
        if (!cancelled) setLoading(false);
        return;
      }
      try {
        const res = await api.request("/auth/me");
        if (cancelled) return;
        // Update user from canonical server data
        const freshUser = res.data;
        setUser(freshUser);
        localStorage.setItem(USER_KEY, JSON.stringify(freshUser));
      } catch (e) {
        if (cancelled) return;
        // Invalid/expired token -> clear state
        if (e.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    validate();
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    // res = { token, user }
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setToken(res.token);
    setUser(res.user);
    return res;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.request("/auth/logout", { method: "POST" });
    } catch {}
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const authenticated = !!token && !!user;

  // Listen for global 401 events from api client to clear state without reload
  useEffect(() => {
    const handler = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener("muleguard:unauthorized", handler);
    return () => window.removeEventListener("muleguard:unauthorized", handler);
  }, []);

  return (
    <AuthContext.Provider value={{ token, user, authenticated, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export { TOKEN_KEY, USER_KEY };
