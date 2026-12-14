/**
 * Truck maintenance: due dates, document renewals and the alerts shown on the
 * truck board (lib/truckMaintenance.ts, lib/trucks.ts).
 */
import { describe, expect, it } from "vitest";
import {
  addMonths,
  checkItemsFor,
  getScheduleStatus,
  getTruckAlerts,
  isReefer,
  maintenanceTypeLabel,
  maintenanceTypesFor,
  renewalState,
  truckDocumentLabel,
} from "@/lib/truckMaintenance";
import { formatTruckLabel, getTruckByPlateNumber } from "@/lib/trucks";
import { makeMaintenanceConfig } from "../../helpers/factories";

const TODAY = "2026-12-14";
const config = makeMaintenanceConfig();

describe("addMonths", () => {
  it("adds calendar months", () => {
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
  });

  it("clamps to the last day of a shorter month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29"); // leap year
  });
});

describe("which types and checks apply to a truck", () => {
  it("spots reefer trucks by their type, in any case", () => {
    expect(isReefer("REEFER VAN TRUCK")).toBe(true);
    expect(isReefer("Reefer van (utility vehicle)")).toBe(true);
    expect(isReefer("DROPSIDE")).toBe(false);
  });

  it("hides reefer-only types from non-reefer trucks", () => {
    expect(maintenanceTypesFor(config.types, "DROPSIDE").map((t) => t.key)).not.toContain("REEFER");
    expect(maintenanceTypesFor(config.types, "REEFER VAN").map((t) => t.key)).toContain("REEFER");
  });

  it("hides archived check items", () => {
    expect(checkItemsFor(config.checkItems, "DROPSIDE").map((i) => i.key)).toEqual(["brakes", "lights"]);
  });

  it("labels by key, falling back to the key itself", () => {
    expect(maintenanceTypeLabel(config.types, "TIRES")).toBe("Tires");
    expect(maintenanceTypeLabel(config.types, "GONE")).toBe("GONE");
    expect(truckDocumentLabel("LTFRB")).toBe("LTFRB franchise");
  });
});

describe("getScheduleStatus", () => {
  const status = (lastDone: Record<string, string>) =>
    Object.fromEntries(
      getScheduleStatus(config.types, "DROPSIDE", lastDone, TODAY).map((s) => [s.type.key, s])
    );

  it("skips unscheduled types like one-off repairs", () => {
    expect(status({})).not.toHaveProperty("REPAIR");
  });

  it("marks never-logged types as 'never'", () => {
    expect(status({}).OIL_CHANGE).toMatchObject({ state: "never", nextDue: null, daysLeft: null });
  });

  it("is overdue once the interval has passed", () => {
    // Oil every 3 months: 2026-08-01 → due 2026-11-01, 43 days before today.
    expect(status({ OIL_CHANGE: "2026-08-01" }).OIL_CHANGE).toMatchObject({
      state: "overdue",
      nextDue: "2026-11-01",
      daysLeft: -43,
    });
  });

  it("is due soon within 14 days, and ok after that", () => {
    expect(status({ OIL_CHANGE: "2026-09-28" }).OIL_CHANGE.state).toBe("due-soon"); // due 12-28
    expect(status({ OIL_CHANGE: "2026-09-29" }).OIL_CHANGE.state).toBe("ok"); // due 12-29
  });
});

describe("renewalState (truck documents)", () => {
  it.each([
    ["2026-12-13", "overdue", -1],
    [TODAY, "due-soon", 0],
    ["2027-01-13", "due-soon", 30],
    ["2027-01-14", "ok", 31],
  ])("due %s → %s", (due, state, daysLeft) => {
    expect(renewalState(due, TODAY)).toEqual({ state, daysLeft });
  });
});

describe("getTruckAlerts", () => {
  it("raises required alerts first: overdue mandatory work and condition issues", () => {
    const alerts = getTruckAlerts(
      config,
      "DROPSIDE",
      { OIL_CHANGE: "2026-08-01" },
      { checkedAt: "2026-12-02", items: { brakes: "issue", lights: "ok", old: "issue" } },
      { INSURANCE: "2026-12-20" },
      TODAY
    );

    expect(alerts.map((a) => [a.level, a.label])).toEqual([
      ["required", "Change oil"],
      ["required", "Condition issues"],
      ["check", "Comprehensive insurance renewal"],
    ]);
    expect(alerts[0].detail).toMatch(/^Overdue by 43 days/);
    // An issue on an archived check item no longer raises an alert.
    expect(alerts[1].detail).toMatch(/^Brakes \(/);
    expect(alerts[2].detail).toMatch(/^Due in 6 days/);
  });

  it("asks for a first log and a monthly check on a truck with no history", () => {
    const alerts = getTruckAlerts(config, "REEFER VAN", {}, null, {}, TODAY);
    expect(alerts).toEqual([
      { level: "check", label: "No maintenance on record", detail: "Log the last Change oil, Reefer service to start tracking" },
      { level: "check", label: "Monthly condition check", detail: "Never done" },
    ]);
  });

  it("asks for this month's check when the last one was last month", () => {
    const alerts = getTruckAlerts(
      config,
      "DROPSIDE",
      { OIL_CHANGE: "2026-12-01" },
      { checkedAt: "2026-11-28", items: {} },
      {},
      TODAY
    );
    expect(alerts.map((a) => a.label)).toEqual(["Monthly condition check"]);
  });

  it("only flags overdue optional maintenance as a recommendation", () => {
    const alerts = getTruckAlerts(
      config,
      "DROPSIDE",
      { OIL_CHANGE: "2026-12-01", TIRES: "2026-01-01" },
      { checkedAt: "2026-12-01", items: {} },
      {},
      TODAY
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ level: "check", label: "Tires" });
  });
});

describe("truck lookup and labels", () => {
  it("finds a truck by plate and formats its label", () => {
    const truck = getTruckByPlateNumber("CCR 4635")!;
    expect(formatTruckLabel(truck)).toBe("CCR 4635 — ISUZU 2010 (REEFER VAN TRUCK)");
  });
});
