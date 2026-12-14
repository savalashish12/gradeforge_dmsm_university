/** P8 route guards (pure helpers, unit-tested per role). */

export const ROLE_HOME: Record<string, string> = {
  student: "/student",
  instructor: "/teacher",
  hod: "/hod",
  admin: "/admin",
  tp_officer: "/tp-officer",
};

export function homeForRole(role: string | null | undefined): string {
  return ROLE_HOME[(role ?? "").toLowerCase()] ?? "/teacher";
}

export function canAccess(role: string | null | undefined, allowed: readonly string[]): boolean {
  return allowed.includes((role ?? "").toLowerCase());
}

/** Which sidebar section a dashboard path selects (first segment after the role base). */
export function sectionFromPath(pathname: string, base: string, fallback: string): string {
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  const seg = rest.split("/").filter(Boolean)[0] ?? "";
  return seg || fallback;
}
