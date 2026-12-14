/**
 * What each employee earns per shipment, their running balance after salary
 * payouts, and shipment totals (lib/payout.ts).
 */
import { describe, expect, it } from "vitest";
import {
  buildPayoutLedger,
  calculatePayoutPreview,
  formatMonthLabel,
  getEmployeePayoutForShipment,
  getEmployeeRoleInShipment,
  getEmployeeShipmentEntries,
  getEmployeeStats,
  getHelperPayoutForShipment,
  getMonthKey,
  getMonthlyEarningsTotal,
  getPayoutForRole,
  getShipmentExtraHelperPayout,
  getShipmentTotalPayout,
} from "@/lib/payout";
import { makePayment, makeShipment } from "../../helpers/factories";

const JUAN = "Juan Dela Cruz";

describe("getEmployeeRoleInShipment", () => {
  const shipment = makeShipment({ driver: "A", helper: "B", extraHelper: "C" });

  it("finds the employee's role", () => {
    expect(getEmployeeRoleInShipment(shipment, "A")).toBe("Driver");
    expect(getEmployeeRoleInShipment(shipment, "B")).toBe("Helper");
    expect(getEmployeeRoleInShipment(shipment, "C")).toBe("Extra Helper");
  });

  it("returns null for someone not on the trip", () => {
    expect(getEmployeeRoleInShipment(shipment, "Z")).toBeNull();
  });
});

describe("getPayoutForRole", () => {
  it("reads the rate table for the route, client and band", () => {
    expect(getPayoutForRole("ILAGAN CITY, ISABELA", "Driver", "Pepsi", "1-120KM")).toBe(500);
    expect(getPayoutForRole("ILAGAN CITY, ISABELA", "Helper", "Pepsi", "1-120KM")).toBe(400);
    expect(getPayoutForRole("ILAGAN CITY, ISABELA", "Extra Helper", "Pepsi", "1-120KM")).toBe(400);
  });

  it("is 0 for an unknown route", () => {
    expect(getPayoutForRole("NOWHERE", "Driver")).toBe(0);
  });
});

describe("getEmployeePayoutForShipment", () => {
  it("uses the payout stored on the shipment when there is one", () => {
    const entry = getEmployeePayoutForShipment(makeShipment({ driver: JUAN, driverPayout: 777 }), JUAN);
    expect(entry).toMatchObject({ role: "Driver", payout: 777 });
  });

  it("falls back to the rate table when nothing is stored", () => {
    const entry = getEmployeePayoutForShipment(makeShipment({ driver: "Other", helper: JUAN }), JUAN);
    expect(entry).toMatchObject({ role: "Helper", payout: 400 });
  });

  it("returns null when the employee wasn't on the shipment", () => {
    expect(getEmployeePayoutForShipment(makeShipment(), "Nobody")).toBeNull();
  });
});

describe("getEmployeeShipmentEntries / getEmployeeStats", () => {
  const shipments = [
    makeShipment({ id: "s1", date: "2026-11-02", driver: JUAN, driverPayout: 500 }),
    makeShipment({ id: "s2", date: "2026-12-09", driver: "Other", helper: JUAN, helperPayout: 400 }),
    makeShipment({ id: "s3", date: "2026-12-01", driver: "Other", helper: "Other" }),
  ];

  it("keeps only the employee's shipments, newest first", () => {
    const entries = getEmployeeShipmentEntries(shipments, JUAN);
    expect(entries.map((entry) => entry.shipment.id)).toEqual(["s2", "s1"]);
  });

  it("counts shipments and sums payouts", () => {
    expect(getEmployeeStats(shipments, JUAN)).toEqual({ shipmentCount: 2, totalPayout: 900 });
  });

  it("totals one month's earnings", () => {
    const entries = getEmployeeShipmentEntries(shipments, JUAN);
    expect(getMonthlyEarningsTotal(entries, "2026-12")).toBe(400);
    expect(getMonthlyEarningsTotal(entries, "2026-10")).toBe(0);
  });
});

describe("buildPayoutLedger", () => {
  const shipments = [
    makeShipment({ id: "s1", date: "2026-12-01", driver: JUAN, driverPayout: 500 }),
    // Not yet approved: listed, but doesn't count toward the balance.
    makeShipment({ id: "s2", date: "2026-12-05", driver: JUAN, driverPayout: 650, approved: false }),
    makeShipment({ id: "s3", date: "2026-12-08", driver: "Other", helper: JUAN, helperPayout: 400 }),
  ];
  const payments = [makePayment({ id: "p1", paidAt: "2026-12-05", amount: 300 })];

  const ledger = buildPayoutLedger(shipments, JUAN, payments);

  it("lists rows newest first", () => {
    expect(ledger.map((row) => row.id)).toEqual([
      "shipment-s3-Helper",
      "payment-p1",
      "shipment-s2-Driver",
      "shipment-s1-Driver",
    ]);
  });

  it("keeps a running balance: earned minus paid, skipping unapproved shipments", () => {
    expect(ledger.map((row) => row.balanceAfter)).toEqual([600, 200, 500, 500]);
  });

  it("puts a shipment before a payment made on the same day", () => {
    const sameDay = ledger.filter((row) => row.date === "2026-12-05");
    expect(sameDay.map((row) => row.kind)).toEqual(["payment", "shipment"]); // reversed order
  });

  it("describes payment rows as salary payouts", () => {
    const payment = ledger.find((row) => row.kind === "payment")!;
    expect(payment).toMatchObject({ description: "Salary payout", earned: 0, paid: 300, role: null });
  });

  it("allows payout amounts with more than two decimals", () => {
    const result = buildPayoutLedger(
      [makeShipment({ driver: JUAN, driverPayout: 1000 })],
      JUAN,
      [makePayment({ paidAt: "2026-12-31", amount: 333.333 })]
    );
    expect(result[0].balanceAfter).toBeCloseTo(666.667, 3);
  });
});

describe("shipment totals", () => {
  it("sums stored driver, helper and extra helper payouts", () => {
    const shipment = makeShipment({ driverPayout: 500, helperPayout: 400, extraHelperPayout: 350, extraHelper: "X" });
    expect(getShipmentTotalPayout(shipment)).toBe(1250);
    expect(getShipmentExtraHelperPayout(shipment)).toBe(350);
  });

  it("falls back to rate-table amounts when nothing is stored", () => {
    expect(getShipmentTotalPayout(makeShipment({ extraHelper: "X" }))).toBe(500 + 400 + 400);
  });

  it("leaves out the helper when no helper was assigned", () => {
    const shipment = makeShipment({ helper: "  " });
    expect(getShipmentTotalPayout(shipment)).toBe(500);
    expect(getHelperPayoutForShipment(shipment.farthestRoute, "Pepsi", "1-120KM", shipment)).toBe(0);
  });

  it("has no extra helper share without an extra helper", () => {
    expect(getShipmentExtraHelperPayout(makeShipment())).toBe(0);
  });
});

describe("calculatePayoutPreview", () => {
  it("previews the three role rates for a route", () => {
    expect(calculatePayoutPreview("ILAGAN CITY, ISABELA", true, "Pepsi", "121-200KM")).toEqual({
      driverRate: 650,
      helperRate: 450,
      extraHelperRate: 450,
    });
  });

  it("returns null for an unknown route", () => {
    expect(calculatePayoutPreview("NOWHERE", false)).toBeNull();
  });
});

describe("month helpers", () => {
  it("takes YYYY-MM from a date", () => {
    expect(getMonthKey("2026-12-14")).toBe("2026-12");
  });

  it("formats a month key as a readable label", () => {
    expect(formatMonthLabel("2026-12")).toMatch(/December.*2026/);
  });
});
