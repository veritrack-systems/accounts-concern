import { describe, expect, it } from "vitest";
import { ROLE_RANK, mayManage } from "@/lib/portal-role";

/**
 * The team screen offers roles the API will accept. The server is authoritative
 * (`accounts.models.may_manage`); this pins the client mirror imported by the
 * team screen so a change to one side without the other is caught here.
 */
describe("role hierarchy mirrors the server", () => {
  it("lets a partner administer every role", () => {
    for (const target of Object.keys(ROLE_RANK)) {
      expect(mayManage("partner", target)).toBe(true);
    }
  });

  it("lets a manager administer staff and clients only", () => {
    expect(mayManage("manager", "staff")).toBe(true);
    expect(mayManage("manager", "client")).toBe(true);
    expect(mayManage("manager", "partner")).toBe(false);
  });

  it("lets a staff member administer clients only", () => {
    expect(mayManage("staff", "client")).toBe(true);
    expect(mayManage("staff", "staff")).toBe(false);
    expect(mayManage("staff", "manager")).toBe(false);
    expect(mayManage("staff", "partner")).toBe(false);
  });

  it("lets nobody but a partner administer a partner", () => {
    for (const actor of ["manager", "staff", "client"]) {
      expect(mayManage(actor, "partner")).toBe(false);
    }
  });

  it("refuses a client every management action", () => {
    for (const target of Object.keys(ROLE_RANK)) {
      expect(mayManage("client", target)).toBe(false);
    }
  });
});
