/**
 * Turning database rows into the shapes the UI uses (lib/mappers/*).
 * Rows are hand-built objects; no database is involved.
 */
import { describe, expect, it } from "vitest";
import type { ShipmentLog } from "@prisma/client";
import { mapExpenseToUi } from "@/lib/mappers/expense";
import { mapSalaryPaymentToUi } from "@/lib/mappers/salaryPayment";
import { resolveShipmentRemarkFields, trimOrNull } from "@/lib/mappers/shipmentRemarks";

type ExpenseRow = Parameters<typeof mapExpenseToUi>[0];
type PaymentRow = Parameters<typeof mapSalaryPaymentToUi>[0];

function shipmentRow(fields: Pick<ShipmentLog, "remarks" | "extraHelperNote" | "hasExtraHelper">) {
  return fields as ShipmentLog;
}

describe("resolveShipmentRemarkFields", () => {
  it("uses the separate extra helper note when there is one", () => {
    expect(
      resolveShipmentRemarkFields(shipmentRow({ remarks: "Late", extraHelperNote: "Joined at Ilagan", hasExtraHelper: true }))
    ).toEqual({ remarks: "Late", extraHelperNote: "Joined at Ilagan" });
  });

  it("splits legacy rows that stored both in remarks, on the first line break", () => {
    expect(
      resolveShipmentRemarkFields(shipmentRow({ remarks: "Late\n  Joined at Ilagan  ", extraHelperNote: null, hasExtraHelper: true }))
    ).toEqual({ remarks: "Late", extraHelperNote: "Joined at Ilagan" });
  });

  it("leaves multi-line remarks alone when there was no extra helper", () => {
    expect(
      resolveShipmentRemarkFields(shipmentRow({ remarks: "Line 1\nLine 2", extraHelperNote: null, hasExtraHelper: false }))
    ).toEqual({ remarks: "Line 1\nLine 2", extraHelperNote: null });
  });

  it("treats missing remarks as empty", () => {
    expect(
      resolveShipmentRemarkFields(shipmentRow({ remarks: null, extraHelperNote: null, hasExtraHelper: false }))
    ).toEqual({ remarks: "", extraHelperNote: null });
  });

  it("trimOrNull turns blank text into null", () => {
    expect(trimOrNull("  hi ")).toBe("hi");
    expect(trimOrNull("   ")).toBeNull();
    expect(trimOrNull(undefined)).toBeNull();
  });
});

describe("mapSalaryPaymentToUi", () => {
  const row = {
    id: "pay-1",
    employeeId: "emp-1",
    amount: 1234.567,
    paidAt: new Date("2026-12-12T00:00:00Z"),
    note: "December",
    createdById: "user-1",
    createdBy: { email: "admin@example.com", employee: { fullName: "Maria Admin" } },
  } as unknown as PaymentRow;

  it("formats the date and keeps the exact amount", () => {
    expect(mapSalaryPaymentToUi(row)).toEqual({
      id: "pay-1",
      employeeId: "emp-1",
      amount: 1234.567,
      paidAt: "2026-12-12",
      note: "December",
      createdById: "user-1",
      createdByName: "Maria Admin",
    });
  });

  it("names the logger by email when their login has no employee", () => {
    const noEmployee = { ...row, createdBy: { email: "admin@example.com", employee: null } } as unknown as PaymentRow;
    expect(mapSalaryPaymentToUi(noEmployee).createdByName).toBe("admin@example.com");
  });
});

describe("mapExpenseToUi", () => {
  const row = {
    id: "exp-1",
    date: new Date("2026-12-03T00:00:00Z"),
    category: "FUEL",
    amount: 1120,
    address: "Cauayan Petron",
    invoiceNo: "INV-77",
    vatRegNo: "122 651 054 00000",
    vatPurchase: 1000,
    inputTax: 1120,
    description: null,
    isFlagged: true,
    isReimbursed: false,
    isCredit: true,
    createdBy: { email: "admin@example.com", employee: null },
    employee: { id: "emp-1", fullName: "Juan Dela Cruz" },
    truck: { id: "trk-3", plateNumber: "CCR 4635", make: "ISUZU", yearModel: 2010, truckType: "REEFER VAN TRUCK" },
  } as unknown as ExpenseRow;

  it("renames flags, labels the truck and fills blanks", () => {
    expect(mapExpenseToUi(row)).toMatchObject({
      date: "2026-12-03",
      description: "",
      flagged: true,
      reimbursed: false,
      credit: true,
      employeeName: "Juan Dela Cruz",
      truckId: "trk-3",
      truckLabel: "CCR 4635 — ISUZU 2010 (REEFER VAN TRUCK)",
      createdByName: "admin@example.com",
    });
  });

  it("leaves truck and employee empty when none is linked", () => {
    const unlinked = { ...row, truck: null, employee: null } as unknown as ExpenseRow;
    expect(mapExpenseToUi(unlinked)).toMatchObject({ truckId: null, truckLabel: null, employeeId: null, employeeName: null });
  });
});
