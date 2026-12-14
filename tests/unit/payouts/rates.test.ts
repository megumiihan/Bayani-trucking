/**
 * Static destination rate tables and how a shipment's route is matched to a
 * rate (lib/rates.ts).
 */
import { describe, expect, it } from "vitest";
import {
  formatRouteDescription,
  formatRouteLabel,
  getDefaultRouteRate,
  getDestinationRoute,
  getUniqueRouteNamesForClient,
  pickDefaultRouteRate,
  resolveShipmentRate,
  uniqueDestinationRouteNames,
  type DestinationRouteRate,
} from "@/lib/rates";

function rate(overrides: Partial<DestinationRouteRate>): DestinationRouteRate {
  return {
    id: "r",
    client: "Pepsi",
    routeName: "ROUTE",
    distance: "",
    driverBaseRate: 0,
    helperBaseRate: 0,
    extraHelperBaseRate: 0,
    ...overrides,
  };
}

describe("route labels", () => {
  it("includes the distance band when there is one", () => {
    const withBand = rate({ routeName: "ILAGAN", distance: "1-120KM" });
    expect(formatRouteDescription(withBand)).toBe("ILAGAN (1-120KM)");
    expect(formatRouteLabel(withBand)).toBe("ILAGAN — 1-120KM");
  });

  it("is just the route name when there is no band", () => {
    expect(formatRouteLabel(rate({ routeName: "AREA 2" }))).toBe("AREA 2");
  });
});

describe("getUniqueRouteNamesForClient", () => {
  it("lists each route once, sorted", () => {
    const names = getUniqueRouteNamesForClient("Pepsi");
    expect(names).toContain("ILAGAN CITY, ISABELA");
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });
});

describe("getDestinationRoute", () => {
  it("finds an exact client + route + band match", () => {
    expect(getDestinationRoute("Pepsi", "ILAGAN CITY, ISABELA", "121-200KM")?.driverBaseRate).toBe(650);
  });

  it("refuses to guess when a route has several bands and none match", () => {
    expect(getDestinationRoute("Pepsi", "ILAGAN CITY, ISABELA", "999KM")).toBeUndefined();
  });

  it("returns the only rate of a single-band route", () => {
    expect(getDestinationRoute("Big Mak", "AREA 2", "anything")?.driverBaseRate).toBe(500);
  });
});

describe("getDefaultRouteRate", () => {
  it("picks the shortest distance band", () => {
    expect(getDefaultRouteRate("Pepsi", "TUGUEGARAO CITY, CAGAYAN")?.distance).toBe("121-200KM");
  });

  it("returns undefined for an unknown route", () => {
    expect(getDefaultRouteRate("Pepsi", "NOWHERE")).toBeUndefined();
  });
});

describe("resolveShipmentRate", () => {
  it("prefers the exact band", () => {
    expect(resolveShipmentRate("Pepsi", "TUGUEGARAO CITY, CAGAYAN", "201-260KM")?.driverBaseRate).toBe(800);
  });

  it("falls back to the default band when the band is missing", () => {
    expect(resolveShipmentRate("Pepsi", "TUGUEGARAO CITY, CAGAYAN", null)?.driverBaseRate).toBe(650);
  });

  it("maps legacy short route names to the full route", () => {
    expect(resolveShipmentRate("Pepsi", "Tuguegarao", null)?.routeName).toBe("TUGUEGARAO CITY, CAGAYAN");
  });

  it("only applies a legacy alias to the client it belongs to", () => {
    expect(resolveShipmentRate("Big Mak", "Tuguegarao", null)).toBeUndefined();
  });
});

describe("uniqueDestinationRouteNames (database routes)", () => {
  it("skips weight-tier routes and other clients", () => {
    const routes = [
      rate({ client: "Pepsi", routeName: "B" }),
      rate({ client: "Pepsi", routeName: "A" }),
      rate({ client: "Pepsi", routeName: "A", distance: "121-200KM" }),
      rate({ client: "Pepsi", routeName: "HEAVY", weightKg: 2000 }),
      rate({ client: "Big Mak", routeName: "C" }),
    ];
    expect(uniqueDestinationRouteNames(routes, "Pepsi")).toEqual(["A", "B"]);
  });
});

describe("pickDefaultRouteRate", () => {
  it("returns undefined for no matches and the only match for one", () => {
    expect(pickDefaultRouteRate([])).toBeUndefined();
    expect(pickDefaultRouteRate([{ distance: "X" }])).toEqual({ distance: "X" });
  });

  it("orders known bands shortest first and unknown bands last", () => {
    const picked = pickDefaultRouteRate([
      { distance: "UNKNOWN" },
      { distance: "201-260KM" },
      { distance: "121-200KM" },
    ]);
    expect(picked?.distance).toBe("121-200KM");
  });
});
