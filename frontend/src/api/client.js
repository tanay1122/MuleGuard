function resolveBase() {
  const raw = (import.meta.env.VITE_API_URL || "").trim();
  if (!raw) return "/api";
  // Remove trailing slashes for consistent joining
  const noSlash = raw.replace(/\/+$/, "");
  // If absolute URL (http/https) and missing /api suffix, append it.
  // This makes Vercel env resilient to https://host vs https://host/api misconfiguration.
  // Keeps "/api" and "http://localhost:4000/api" unchanged.
  if (/^https?:\/\//i.test(noSlash) && !/\/api$/i.test(noSlash)) {
    return `${noSlash}/api`;
  }
  return noSlash;
}
const BASE = resolveBase();
const TOKEN_KEY = "muleguard_token";

function getToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

function clearAuthAndRedirect() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem("muleguard_user");
  } catch {}
  // Avoid redirect loop if already on /login
  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    // Use event so AuthContext can sync, but also hard redirect as fallback
    window.dispatchEvent(new CustomEvent("muleguard:unauthorized"));
    // Delay to allow SPA navigation to handle; fallback to href if still not redirected
    setTimeout(() => {
      if (window.location.pathname !== "/login") window.location.href = "/login";
    }, 100);
  }
}

async function request(path, opts = {}) {
  const token = getToken();
  const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      // Central 401 handling - clear auth except for login endpoint itself
      const isAuthEndpoint = path.startsWith("/auth/login") || path.startsWith("/auth/logout");
      if (!isAuthEndpoint) {
        clearAuthAndRedirect();
      }
    }
    const err = new Error(body.error || `Request failed ${res.status}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

export const api = { request, BASE };
