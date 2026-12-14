/**
 * Money rounding, VAT and withholding tax on billables (sales invoices), and
 * VAT on expenses (lib/bookkeeping.ts, lib/expenses.ts).
 */
import { describe, expect, it } from "vitest";
import {
  billableAmountDue,
  computeBillableBreakdown,
  isBookkeepingLedger,
  roundMoney,
} from "@/lib/bookkeeping";
import {
  computeExpenseVat,
  expenseAllowsTruck,
  expenseCategoryLabel,
} from "@/lib/expenses";

describe("roundMoney", () => {
  it("rounds to centavos", () => {
    expect(roundMoney(10.004)).toBe(10);
    expect(roundMoney(10.006)).toBe(10.01);
    expect(roundMoney(892.857142)).toBe(892.86);
  });
});

describe("computeBillableBreakdown", () => {
  it("splits a VAT-inclusive invoice into taxable amount, 12% VAT and 2% withholding", () => {
    expect(computeBillableBreakdown(11_200, true, true)).toEqual({
      taxableAmt: 10_000,
      outputTax: 1_200,
      withholdingTax: 200,
      totalTax: 1_400,
      totalAmountDue: 11_000,
    });
  });

  it("charges no tax lines when both deductions are off", () => {
    expect(computeBillableBreakdown(11_200, false, false)).toEqual({
      taxableAmt: 10_000,
      outputTax: 0,
      withholdingTax: 0,
      totalTax: 0,
      totalAmountDue: 11_200,
    });
  });

  it("rounds every line to centavos", () => {
    expect(computeBillableBreakdown(1_000, true, true)).toEqual({
      taxableAmt: 892.86,
      outputTax: 107.14,
      withholdingTax: 17.86,
      totalTax: 125,
      totalAmountDue: 982.14,
    });
  });
});

describe("billableAmountDue", () => {
  it("is the invoice total less what the client withholds", () => {
    expect(billableAmountDue(11_200, 200)).toBe(11_000);
  });
});

describe("isBookkeepingLedger", () => {
  it("accepts the four ledger tabs only", () => {
    expect(isBookkeepingLedger("billables")).toBe(true);
    expect(isBookkeepingLedger("collection-receipt")).toBe(true);
    expect(isBookkeepingLedger("payroll")).toBe(false);
  });
});

describe("computeExpenseVat", () => {
  it("backs the VAT purchase out of a VAT-inclusive amount", () => {
    expect(computeExpenseVat(1_120).vatPurchase).toBe(1_000);
  });

  // CURRENT BEHAVIOUR, flagged in tests/TESTING.md: "input tax" comes out as
  // VAT purchase × 1.12 (the gross amount again), not the 12% VAT portion.
  // If that's corrected, change the expected value here to 120.
  it("currently reports input tax as VAT purchase × 1.12", () => {
    expect(computeExpenseVat(1_120).inputTax).toBe(1_120);
  });
});

describe("expense categories", () => {
  it("only lets maintenance and fuel expenses link to a truck", () => {
    expect(expenseAllowsTruck("FUEL")).toBe(true);
    expect(expenseAllowsTruck("MAINTENANCE_AND_REPAIRS")).toBe(true);
    expect(expenseAllowsTruck("SALARY")).toBe(false);
  });

  it("has a readable label", () => {
    expect(expenseCategoryLabel("LOAN_INTERESTS")).toBe("Loan interests");
  });
});
