/**
 * The shipments dashboard filters: date ranges, status, search, and keeping
 * filters in the URL (lib/shipmentFilters.ts).
 */
import { describe, expect, it, vi } from "vitest";
import {
  defaultShipmentFilters,
  describeDateRange,
  filterShipments,
  filterShipmentsInScope,
  filtersToSearchParams,
  getActiveFilterChips,
  getUniqueClients,
  hasActiveFilters,
  isWithinDateDuration,
  parseFiltersFromSearchParams,
  type ShipmentFilters,
} from "@/lib/shipmentFilters";
import { makeShipment } from "../../helpers/factories";

describe("isWithinDateDuration", () => {
  // Wednesday 16 Dec 2026; that week runs Mon 14 – Sun 20.
  const wednesday = new Date(2026, 11, 16, 15, 30);
  const check = (date: string, duration: Parameters<typeof isWithinDateDuration>[1], from = "", to = "") =>
    isWithinDateDuration(date, duration, from, to, wednesday);

  it("'all' matches everything", () => {
    expect(check("1999-01-01", "all")).toBe(true);
  });

  it("'today' matches only the reference day", () => {
    expect(check("2026-12-16", "today")).toBe(true);
    expect(check("2026-12-15", "today")).toBe(false);
  });

  it("'this-week' runs Monday to Sunday", () => {
    expect(check("2026-12-14", "this-week")).toBe(true);
    expect(check("2026-12-20", "this-week")).toBe(true);
    expect(check("2026-12-13", "this-week")).toBe(false);
    expect(check("2026-12-21", "this-week")).toBe(false);
  });

  it("'this-week' on a Sunday still starts the previous Monday", () => {
    const sunday = new Date(2026, 11, 20);
    expect(isWithinDateDuration("2026-12-14", "this-week", "", "", sunday)).toBe(true);
    expect(isWithinDateDuration("2026-12-21", "this-week", "", "", sunday)).toBe(false);
  });

  it("'this-month' covers the 1st to the last day", () => {
    expect(check("2026-12-01", "this-month")).toBe(true);
    expect(check("2026-12-31", "this-month")).toBe(true);
    expect(check("2026-11-30", "this-month")).toBe(false);
  });

  it("'custom' is inclusive on both ends, and open-ended when one side is blank", () => {
    expect(check("2026-12-01", "custom", "2026-12-01", "2026-12-05")).toBe(true);
    expect(check("2026-12-05", "custom", "2026-12-01", "2026-12-05")).toBe(true);
    expect(check("2026-12-06", "custom", "2026-12-01", "2026-12-05")).toBe(false);
    expect(check("2030-01-01", "custom", "2026-12-01", "")).toBe(true);
    expect(check("2000-01-01", "custom", "", "2026-12-05")).toBe(true);
  });

  it("'custom' with no dates matches nothing", () => {
    expect(check("2026-12-16", "custom")).toBe(false);
  });
});

describe("filterShipments", () => {
  const shipments = [
    makeShipment({ id: "a", client: "Pepsi", approved: true, driver: "Juan", plateNumber: "CCR 4635" }),
    makeShipment({ id: "b", client: "Bounty", approved: false, secretaryApproved: true, waybillNumber: "WB-XYZ" }),
    makeShipment({ id: "c", client: "Pepsi", approved: false, flagged: true, extraHelperNote: "Joined at Ilagan" }),
  ];
  const ids = (filters: Partial<ShipmentFilters>) =>
    filterShipments(shipments, { ...defaultShipmentFilters, ...filters }).map((s) => s.id);

  it("filters by client", () => {
    expect(ids({ client: "Pepsi" })).toEqual(["a", "c"]);
  });

  it("filters by status", () => {
    expect(ids({ status: "approved" })).toEqual(["a"]);
    expect(ids({ status: "pending" })).toEqual(["b", "c"]);
    expect(ids({ status: "preapproved" })).toEqual(["b"]);
    expect(ids({ status: "flagged" })).toEqual(["c"]);
  });

  it("searches driver, plate, shipment and waybill numbers, case-insensitively", () => {
    expect(ids({ search: "wb-xyz" })).toEqual(["b"]);
    expect(ids({ search: "  ccr 4635 " })).toEqual(["a", "b", "c"]); // all share the default plate
  });

  it("can show only shipments with extra helper notes", () => {
    expect(ids({ extraHelper: "with-notes" })).toEqual(["c"]);
  });

  it("'in scope' ignores the status filter", () => {
    const scoped = filterShipmentsInScope(shipments, { ...defaultShipmentFilters, status: "approved" });
    expect(scoped).toHaveLength(3);
  });

  it("lists each client once, sorted", () => {
    expect(getUniqueClients(shipments)).toEqual(["Bounty", "Pepsi"]);
  });
});

describe("filters in the URL", () => {
  const filters: ShipmentFilters = {
    search: "juan",
    client: "Pepsi",
    dateDuration: "custom",
    customStartDate: "2026-12-01",
    customEndDate: "2026-12-14",
    extraHelper: "with-notes",
    status: "pending",
  };

  it("survives a round trip through search params", () => {
    expect(parseFiltersFromSearchParams(filtersToSearchParams(filters))).toEqual(filters);
  });

  it("leaves default values out of the URL", () => {
    expect(filtersToSearchParams(defaultShipmentFilters).toString()).toBe("");
  });

  it("falls back to defaults for unknown values", () => {
    const parsed = parseFiltersFromSearchParams(new URLSearchParams("duration=yesterday&status=lost"));
    expect(parsed.dateDuration).toBe("all");
    expect(parsed.status).toBe("all");
  });
});

describe("filter descriptions and chips", () => {
  it("describes the date range in plain words", () => {
    expect(describeDateRange({ ...defaultShipmentFilters, dateDuration: "this-week" })).toBe("this week");
    const custom = { ...defaultShipmentFilters, dateDuration: "custom" as const };
    expect(describeDateRange({ ...custom, customStartDate: "2026-12-01", customEndDate: "2026-12-14" })).toBe("2026-12-01 – 2026-12-14");
    expect(describeDateRange({ ...custom, customStartDate: "2026-12-01" })).toBe("from 2026-12-01");
    expect(describeDateRange({ ...custom, customEndDate: "2026-12-14" })).toBe("up to 2026-12-14");
    expect(describeDateRange(custom)).toBe("custom range");
  });

  it("knows when any filter is on", () => {
    expect(hasActiveFilters(defaultShipmentFilters)).toBe(false);
    expect(hasActiveFilters({ ...defaultShipmentFilters, search: "  " })).toBe(false);
    expect(hasActiveFilters({ ...defaultShipmentFilters, status: "flagged" })).toBe(true);
  });

  it("makes one chip per active filter", () => {
    const filters = { ...defaultShipmentFilters, search: "juan", client: "Pepsi", status: "flagged" as const };
    const chips = getActiveFilterChips(filters, () => {});
    expect(chips.map((chip) => chip.label)).toEqual(["Search: juan", "Client: Pepsi", "Flagged"]);
  });

  it("removing the date chip clears the custom range too", () => {
    const onChange = vi.fn();
    const filters = {
      ...defaultShipmentFilters,
      dateDuration: "custom" as const,
      customStartDate: "2026-12-01",
      customEndDate: "",
    };
    const [chip] = getActiveFilterChips(filters, onChange);
    expect(chip.label).toBe("Date: Custom Range (2026-12-01 – …)");
    chip.onRemove();
    expect(onChange).toHaveBeenCalledWith(defaultShipmentFilters);
  });
});
