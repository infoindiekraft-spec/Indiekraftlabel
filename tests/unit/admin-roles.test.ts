import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS, roleAllows, sectionsFor } from "@/features/admin/roles";

describe("admin roles", () => {
  it("lets admin do what staff can, but not the reverse", () => {
    expect(roleAllows(["admin"], "staff")).toBe(true);
    expect(roleAllows(["admin"], "admin")).toBe(true);
    expect(roleAllows(["staff"], "staff")).toBe(true);
    expect(roleAllows(["staff"], "admin")).toBe(false);
    expect(roleAllows([], "staff")).toBe(false);
  });

  it("shows staff only staff sections", () => {
    expect(sectionsFor([])).toEqual([]);
    expect(sectionsFor(["staff"]).every((s) => s.role === "staff")).toBe(true);
    expect(sectionsFor(["admin"])).toEqual(ADMIN_SECTIONS);
  });

  it("keeps every section inside /admin", () => {
    for (const s of ADMIN_SECTIONS) expect(s.href === "/admin" || s.href.startsWith("/admin/")).toBe(true);
  });
});
