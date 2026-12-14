import { describe, expect, it } from "vitest";
import { dashboardForRole } from "./roleDash";

describe("dashboardForRole route guard", () => {
  it("maps each of the 5 roles to its dashboard", () => {
    expect(dashboardForRole("admin")).toBe("admin");
    expect(dashboardForRole("hod")).toBe("hod");
    expect(dashboardForRole("student")).toBe("student");
    expect(dashboardForRole("tp_officer")).toBe("tp_officer");
    expect(dashboardForRole("instructor")).toBe("teacher");
  });

  it("is case-insensitive and falls back safely", () => {
    expect(dashboardForRole("STUDENT")).toBe("student");
    expect(dashboardForRole("")).toBe("teacher");
    expect(dashboardForRole(null)).toBe("teacher");
    expect(dashboardForRole(undefined)).toBe("teacher");
    expect(dashboardForRole("superuser")).toBe("teacher");
  });
});
