import { api } from "./client.js";

export function login(email, password) {
  return api.request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function me() {
  return api.request("/auth/me");
}

export function logout() {
  return api.request("/auth/logout", { method: "POST" }).catch(() => ({ message: "logged out" }));
}
