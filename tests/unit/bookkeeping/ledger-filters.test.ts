/**
 * Filtering the bookkeeping ledgers: billables, collection receipts and
 * expenses (lib/billableFilters.ts, lib/expenseFilters.ts).
 */
import { describe, expect, it } from "vitest";
import {
  defaultBillableFilters,
  filterBillables,
  filterCollectionReceipts,
  hasActiveBillableFilters,
} from "@/lib/billableFilters";
import {
  defaultExpenseFilters,
  filterExpenses,
  hasActiveExpenseFilters,
} from "@/lib/expenseFilters";
import { makeBillable, makeExpense, makeReceipt } from "../../helpers/factories";

describe("billable and receipt filters", () => {
  const billables = [
    makeBillable({ id: "b1", clientId: "c1", date: "2026-11-30" }),
    makeBillable({ id: "b2", clientId: "c2", date: "2026-12-05" }),
    makeBillable({ id: "b3", clientId: "c1", date: "2026-12-20" }),
  ];

  it("keeps everything with the default filters", () => {
    expect(filterBillables(billables, defaultBillableFilters)).toHaveLength(3);
  });

  it("filters by any of the selected clients", () => {
    const ids = filterBillables(billables, { ...defaultBillableFilters, clientIds: ["c1"] }).map((b) => b.id);
    expect(ids).toEqual(["b1", "b3"]);
  });

  it("filters by an inclusive custom date range", () => {
    const filters = { ...defaultBillableFilters, customStartDate: "2026-12-01", customEndDate: "2026-12-20" };
    expect(filterBillables(billables, filters).map((b) => b.id)).toEqual(["b2", "b3"]);
  });

  it("filters receipts by their paid date", () => {
    const receipts = [
      makeReceipt({ id: "r1", datePaid: "2026-11-01" }),
      makeReceipt({ id: "r2", datePaid: "2026-12-01" }),
    ];
    const filters = { ...defaultBillableFilters, customStartDate: "2026-12-01" };
    expect(filterCollectionReceipts(receipts, filters).map((r) => r.id)).toEqual(["r2"]);
  });

  it("knows when any filter is on", () => {
    expect(hasActiveBillableFilters(defaultBillableFilters)).toBe(false);
    expect(hasActiveBillableFilters({ ...defaultBillableFilters, clientIds: ["c1"] })).toBe(true);
    expect(hasActiveBillableFilters({ ...defaultBillableFilters, customEndDate: "2026-12-31" })).toBe(true);
  });
});

describe("expense filters", () => {
  const expenses = [
    makeExpense({ id: "e1", category: "FUEL", description: "Diesel", date: "2026-12-01" }),
    makeExpense({ id: "e2", category: "SALARY", description: "Payroll", address: "Office", invoiceNo: "PAY-1", date: "2026-12-02" }),
    makeExpense({ id: "e3", category: "FUEL", createdByName: "Maria", description: "Gasoline", date: "2026-11-15" }),
  ];

  it("filters by category", () => {
    const ids = filterExpenses(expenses, { ...defaultExpenseFilters, category: "FUEL" }).map((e) => e.id);
    expect(ids).toEqual(["e1", "e3"]);
  });

  it("searches across text fields, case-insensitively", () => {
    expect(filterExpenses(expenses, { ...defaultExpenseFilters, search: "payroll" }).map((e) => e.id)).toEqual(["e2"]);
    expect(filterExpenses(expenses, { ...defaultExpenseFilters, search: "MARIA" }).map((e) => e.id)).toEqual(["e3"]);
  });

  it("filters by custom date range", () => {
    const filters = {
      ...defaultExpenseFilters,
      dateDuration: "custom" as const,
      customStartDate: "2026-12-01",
      customEndDate: "2026-12-31",
    };
    expect(filterExpenses(expenses, filters).map((e) => e.id)).toEqual(["e1", "e2"]);
  });

  it("knows when any filter is on (blank search doesn't count)", () => {
    expect(hasActiveExpenseFilters({ ...defaultExpenseFilters, search: "   " })).toBe(false);
    expect(hasActiveExpenseFilters({ ...defaultExpenseFilters, category: "FUEL" })).toBe(true);
  });
});
