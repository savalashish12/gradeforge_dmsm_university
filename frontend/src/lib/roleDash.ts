/** P8 route guard: which dashboard shell a role lands on (unit-tested per role). */
export type DashboardKind = "admin" | "hod" | "student" | "tp_officer" | "teacher";

export function dashboardForRole(role: string | null | undefined): DashboardKind {
  switch ((role ?? "").toLowerCase()) {
    case "admin":
      return "admin";
    case "hod":
      return "hod";
    case "student":
      return "student";
    case "tp_officer":
      return "tp_officer";
    default:
      return "teacher";
  }
}
