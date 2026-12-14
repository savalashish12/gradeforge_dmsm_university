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
  // P8: a 401 on an authenticated call ends the session (login itself excluded).
  if (res.status === 401 && token && !path.startsWith("/auth/login")) {
    window.dispatchEvent(new CustomEvent("gf:unauthorized"));
    if (window.location.pathname !== "/login") {
      window.location.href = "/login";
    }
  }
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}
