/**
 * Who may do what: roles, disabled logins and page/action guards (lib/auth.ts).
 * Supabase, Prisma and Next's redirect are stubbed; no real session is used.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getClaims: vi.fn(),
  findProfile: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getClaims: mocks.getClaims } }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { profile: { findUnique: mocks.findProfile } } }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import {
  canLogTruckRecords,
  getSessionUser,
  isLoginDisabled,
  requireAdmin,
  requirePageRole,
  requireStaff,
  requireTruckLogger,
  type SessionUser,
} from "@/lib/auth";

type ProfileRole = "ADMIN" | "SECRETARY" | "EMPLOYEE";
type EmployeeRole = "DRIVER" | "HELPER" | "BOTH" | "SECRETARY";

/** Signs in a fake user with the given profile. */
function signInAs(role: ProfileRole, employee: { role: EmployeeRole; isActive?: boolean } | null = null) {
  mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } }, error: null });
  mocks.findProfile.mockResolvedValue({
    id: "user-1",
    email: "user@bayanitrucking.local",
    role,
    employee: employee && { id: "emp-1", fullName: "Juan", isActive: true, ...employee },
  });
}

function signOut() {
  mocks.getClaims.mockResolvedValue({ data: null, error: null });
}

function user(overrides: Partial<SessionUser>): SessionUser {
  return {
    id: "u",
    email: "u@x",
    role: "employee",
    employeeId: null,
    employeeName: null,
    isDriver: false,
    ...overrides,
  };
}

beforeEach(() => vi.clearAllMocks());

describe("isLoginDisabled", () => {
  it("switches off non-admin logins of inactive employees", () => {
    expect(isLoginDisabled({ role: "EMPLOYEE", employee: { isActive: false } })).toBe(true);
    expect(isLoginDisabled({ role: "SECRETARY", employee: { isActive: false } })).toBe(true);
  });

  it("never switches off admins, active employees or unlinked logins", () => {
    expect(isLoginDisabled({ role: "ADMIN", employee: { isActive: false } })).toBe(false);
    expect(isLoginDisabled({ role: "EMPLOYEE", employee: { isActive: true } })).toBe(false);
    expect(isLoginDisabled({ role: "EMPLOYEE", employee: null })).toBe(false);
  });
});

describe("canLogTruckRecords", () => {
  it("allows office staff and drivers, not helpers", () => {
    expect(canLogTruckRecords(user({ role: "admin" }))).toBe(true);
    expect(canLogTruckRecords(user({ role: "secretary" }))).toBe(true);
    expect(canLogTruckRecords(user({ role: "employee", isDriver: true }))).toBe(true);
    expect(canLogTruckRecords(user({ role: "employee", isDriver: false }))).toBe(false);
  });
});

describe("getSessionUser", () => {
  it("is null when nobody is signed in", async () => {
    signOut();
    expect(await getSessionUser()).toBeNull();
  });

  it("maps database roles to app roles", async () => {
    signInAs("SECRETARY");
    expect((await getSessionUser())?.role).toBe("secretary");
  });

  it("marks drivers and 'both' employees as drivers", async () => {
    signInAs("EMPLOYEE", { role: "BOTH" });
    expect(await getSessionUser()).toMatchObject({ role: "employee", isDriver: true, employeeName: "Juan" });
  });

  it("is null for an inactive employee's login", async () => {
    signInAs("EMPLOYEE", { role: "DRIVER", isActive: false });
    expect(await getSessionUser()).toBeNull();
  });
});

describe("server-action guards", () => {
  it("requireAdmin lets admins through and stops everyone else", async () => {
    signInAs("ADMIN");
    await expect(requireAdmin()).resolves.toMatchObject({ role: "admin" });
    signInAs("SECRETARY");
    await expect(requireAdmin()).rejects.toThrow("Admins only.");
  });

  it("requireStaff allows admins and secretaries, not employees", async () => {
    signInAs("SECRETARY");
    await expect(requireStaff()).resolves.toMatchObject({ role: "secretary" });
    signInAs("EMPLOYEE", { role: "DRIVER" });
    await expect(requireStaff()).rejects.toThrow("Office staff only.");
  });

  it("requireTruckLogger stops helpers", async () => {
    signInAs("EMPLOYEE", { role: "HELPER" });
    await expect(requireTruckLogger()).rejects.toThrow("Only office staff and drivers");
  });

  it("every guard rejects a signed-out visitor", async () => {
    signOut();
    await expect(requireStaff()).rejects.toThrow("Not signed in.");
  });
});

describe("requirePageRole", () => {
  it("sends signed-out visitors to the login page", async () => {
    signOut();
    await expect(requirePageRole(["admin"])).rejects.toThrow("REDIRECT:/login");
  });

  it("sends employees on an admin page to their shipment form", async () => {
    signInAs("EMPLOYEE", { role: "DRIVER" });
    await expect(requirePageRole(["admin"])).rejects.toThrow("REDIRECT:/employee/shipments/new");
  });

  it("sends a secretary on an admin-only page home", async () => {
    signInAs("SECRETARY");
    await expect(requirePageRole(["admin"])).rejects.toThrow("REDIRECT:/");
  });

  it("returns the user when the role is allowed", async () => {
    signInAs("ADMIN");
    await expect(requirePageRole(["admin", "secretary"])).resolves.toMatchObject({ role: "admin" });
  });
});
