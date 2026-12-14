import { describe, expect, it } from "vitest";
import { canAccess, homeForRole, sectionFromPath } from "./guards";
import { dashboardForRole } from "./roleDash";

const ROLES = ["student", "instructor", "hod", "admin", "tp_officer"] as const;

describe("route guards per role", () => {
  it("maps every role to its own dashboard home", () => {
    expect(homeForRole("student")).toBe("/student");
    expect(homeForRole("instructor")).toBe("/teacher");
    expect(homeForRole("hod")).toBe("/hod");
    expect(homeForRole("admin")).toBe("/admin");
    expect(homeForRole("tp_officer")).toBe("/tp-officer");
  });

  it("allows each role only into its own section", () => {
    for (const role of ROLES) {
      expect(canAccess(role, [role])).toBe(true);
      const others = ROLES.filter((r) => r !== role);
      // A student must not reach admin, an instructor must not reach HOD, etc.
      expect(canAccess(role, others)).toBe(false);
    }
  });

  it("dashboardForRole agrees with homeForRole for all 5 roles", () => {
    expect(dashboardForRole("student")).toBe("student");
    expect(dashboardForRole("instructor")).toBe("teacher");
    expect(dashboardForRole("hod")).toBe("hod");
    expect(dashboardForRole("admin")).toBe("admin");
    expect(dashboardForRole("tp_officer")).toBe("tp_officer");
  });

  it("sectionFromPath supports deep links with ids", () => {
    expect(sectionFromPath("/student/results/abc-123", "/student", "overview")).toBe("results");
    expect(sectionFromPath("/teacher/eval/xyz", "/teacher", "overview")).toBe("eval");
    expect(sectionFromPath("/hod", "/hod", "overview")).toBe("overview");
    expect(sectionFromPath("/admin/security", "/admin", "overview")).toBe("security");
  });

  it("unknown or missing roles fall back safely", () => {
    expect(canAccess(null, ["student"])).toBe(false);
    expect(canAccess(undefined, [])).toBe(false);
    expect(homeForRole(undefined)).toBe("/teacher");
  });
});
