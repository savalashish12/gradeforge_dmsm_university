export const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export async function api(path: string, token?: string, init?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  // UI-2: a 401 on an authenticated call notifies the dashboard shell, which
  // shows a "session expired" modal (login excluded; /auth/me failures are
  // handled by RequireRole, which clears stale persisted tokens -> login).
  if (res.status === 401 && token && !path.startsWith("/auth/login") && !path.startsWith("/auth/me")) {
    window.dispatchEvent(new CustomEvent("gf:unauthorized"));
  }
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}
