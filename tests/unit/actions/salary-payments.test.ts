/**
 * Recording and correcting employee salary payouts (lib/actions/payment.ts).
 * The auth guards, Prisma and Next's cache are stubbed, so these tests check
 * the validation and the calls made, never the real database.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireStaff: vi.fn(),
  requireAdmin: vi.fn(),
  employeeFindUnique: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentCreate: vi.fn(),
  paymentUpdate: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireStaff: mocks.requireStaff,
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    employee: { findUnique: mocks.employeeFindUnique },
    salaryPayment: {
      findUnique: mocks.paymentFindUnique,
      create: mocks.paymentCreate,
      update: mocks.paymentUpdate,
    },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { recordSalaryPayment, updateSalaryPayment } from "@/lib/actions/payment";

/** What Prisma would hand back for a saved payment. */
function savedPayment(data: { employeeId?: string; amount: number; paidAt: Date; note: string | null }) {
  return {
    id: "pay-1",
    employeeId: data.employeeId ?? "emp-1",
    amount: data.amount,
    paidAt: data.paidAt,
    note: data.note,
    createdById: "user-admin",
    createdBy: { email: "admin@example.com", employee: null },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.requireStaff.mockResolvedValue({ id: "user-admin", role: "admin" });
  mocks.requireAdmin.mockResolvedValue({ id: "user-admin", role: "admin" });
  mocks.employeeFindUnique.mockResolvedValue({ id: "emp-1" });
  mocks.paymentFindUnique.mockResolvedValue({ employeeId: "emp-1" });
  mocks.paymentCreate.mockImplementation(async ({ data }) => savedPayment(data));
  mocks.paymentUpdate.mockImplementation(async ({ data }) => savedPayment(data));
});

describe("recordSalaryPayment", () => {
  it("saves the payout with a trimmed note and refreshes the pages that show it", async () => {
    const result = await recordSalaryPayment("emp-1", 1500, "2026-12-12", "  December  ");

    expect(result).toEqual({
      success: true,
      payment: expect.objectContaining({ amount: 1500, paidAt: "2026-12-12", note: "December" }),
    });
    expect(mocks.paymentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ employeeId: "emp-1", amount: 1500, note: "December", createdById: "user-admin" }),
      })
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/employees/emp-1");
  });

  it("keeps amounts with more than two decimals exactly", async () => {
    const result = await recordSalaryPayment("emp-1", 123.456, "2026-12-12");
    expect(result.success && result.payment.amount).toBe(123.456);
  });

  it("stores a blank note as null", async () => {
    await recordSalaryPayment("emp-1", 100, "2026-12-12", "   ");
    expect(mocks.paymentCreate.mock.calls[0][0].data.note).toBeNull();
  });

  it.each([0, -50, Number.NaN, Number.POSITIVE_INFINITY])("rejects amount %s without saving", async (amount) => {
    expect(await recordSalaryPayment("emp-1", amount, "2026-12-12")).toEqual({
      success: false,
      error: "Enter an amount greater than zero.",
    });
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });

  it("requires a payment date", async () => {
    expect(await recordSalaryPayment("emp-1", 100, "")).toEqual({
      success: false,
      error: "Payment date is required.",
    });
  });

  it("reports an unknown employee", async () => {
    mocks.employeeFindUnique.mockResolvedValue(null);
    expect(await recordSalaryPayment("missing", 100, "2026-12-12")).toEqual({
      success: false,
      error: "Employee not found.",
    });
  });

  it("turns a failed permission check into an error result", async () => {
    mocks.requireStaff.mockRejectedValue(new Error("Office staff only."));
    expect(await recordSalaryPayment("emp-1", 100, "2026-12-12")).toEqual({
      success: false,
      error: "Office staff only.",
    });
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });
});

describe("updateSalaryPayment", () => {
  it("is admin-only", async () => {
    mocks.requireAdmin.mockRejectedValue(new Error("Admins only."));
    expect(await updateSalaryPayment("pay-1", 100, "2026-12-12")).toEqual({
      success: false,
      error: "Admins only.",
    });
    expect(mocks.paymentUpdate).not.toHaveBeenCalled();
  });

  it("updates amount, date and note", async () => {
    const result = await updateSalaryPayment("pay-1", 2000.125, "2026-12-13", "corrected");
    expect(result).toEqual({
      success: true,
      payment: expect.objectContaining({ amount: 2000.125, paidAt: "2026-12-13", note: "corrected" }),
    });
    expect(mocks.paymentUpdate.mock.calls[0][0].where).toEqual({ id: "pay-1" });
  });

  it("reports a payout that doesn't exist", async () => {
    mocks.paymentFindUnique.mockResolvedValue(null);
    expect(await updateSalaryPayment("gone", 100, "2026-12-12")).toEqual({
      success: false,
      error: "Payout not found.",
    });
  });

  it("validates like recording does", async () => {
    expect((await updateSalaryPayment("pay-1", 0, "2026-12-12")).success).toBe(false);
    expect((await updateSalaryPayment("pay-1", 10, "")).success).toBe(false);
  });
});
