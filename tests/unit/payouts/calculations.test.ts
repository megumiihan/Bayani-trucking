/**
 * Payout formulas for the four client calculation types (lib/calculations.ts):
 * Destination (Pepsi, Big Mak, Roadwise), Livestock (Charoen),
 * Platform (Mobers) and Weight (Bounty).
 */
import { describe, expect, it } from "vitest";
import {
  calculateDestinationPayout,
  calculateLivestockPayout,
  calculatePlatformPayout,
  calculateWeightPayout,
  hasAssignedHelper,
} from "@/lib/calculations";

describe("hasAssignedHelper", () => {
  it("is true only for a non-blank name", () => {
    expect(hasAssignedHelper("Pedro")).toBe(true);
    expect(hasAssignedHelper("   ")).toBe(false);
    expect(hasAssignedHelper("")).toBe(false);
    expect(hasAssignedHelper(null)).toBe(false);
    expect(hasAssignedHelper(undefined)).toBe(false);
  });
});

describe("calculateDestinationPayout", () => {
  it("uses the route + distance band rates", () => {
    expect(
      calculateDestinationPayout({
        client: "Pepsi",
        routeName: "ILAGAN CITY, ISABELA",
        distance: "121-200KM",
        hasExtraHelper: false,
      })
    ).toEqual({ driverPayout: 650, helperPayout: 450, extraHelperPayout: 0 });
  });

  it("falls back to the shortest band when no distance is given", () => {
    const result = calculateDestinationPayout({
      client: "Pepsi",
      routeName: "ILAGAN CITY, ISABELA",
      hasExtraHelper: false,
    });
    expect(result?.driverPayout).toBe(500);
  });

  it("adds the extra helper rate when an extra helper is toggled on", () => {
    const result = calculateDestinationPayout({
      client: "Pepsi",
      routeName: "ILAGAN CITY, ISABELA",
      distance: "1-120KM",
      hasExtraHelper: true,
    });
    expect(result).toEqual({ driverPayout: 500, helperPayout: 400, extraHelperPayout: 400 });
  });

  it("pays no helper share when the trip has no helper", () => {
    const result = calculateDestinationPayout({
      client: "Big Mak",
      routeName: "AREA 3",
      hasExtraHelper: false,
      hasHelper: false,
    });
    expect(result).toEqual({ driverPayout: 700, helperPayout: 0, extraHelperPayout: 0 });
  });

  it("looks a rate up by id when routeId is given, ignoring the name", () => {
    const result = calculateDestinationPayout({
      client: "Pepsi",
      routeName: "ignored",
      routeId: "pepsi-tuguegarao-city-cagayan-201-260km",
      hasExtraHelper: false,
    });
    expect(result?.driverPayout).toBe(800);
  });

  it("returns null for an unknown route", () => {
    expect(
      calculateDestinationPayout({
        client: "Pepsi",
        routeName: "NOWHERE",
        hasExtraHelper: false,
      })
    ).toBeNull();
  });
});

describe("calculateLivestockPayout", () => {
  const base = {
    pighead: 100,
    driverBase: 700,
    helperBase: 700,
    driverRate: 25,
    helperRate: 20,
    hasExtraHelper: false,
  };

  it("pays base + heads × per-head rate for each role", () => {
    expect(calculateLivestockPayout(base)).toEqual({
      driverPayout: 700 + 100 * 25,
      helperPayout: 700 + 100 * 20,
      extraHelperPayout: 0,
    });
  });

  it("pays the extra helper the same as a helper", () => {
    expect(calculateLivestockPayout({ ...base, hasExtraHelper: true })?.extraHelperPayout).toBe(2700);
  });

  it("pays no helper share when there is no helper", () => {
    expect(calculateLivestockPayout({ ...base, hasHelper: false })?.helperPayout).toBe(0);
  });

  it.each([
    ["zero heads", { pighead: 0 }],
    ["too many heads", { pighead: 201 }],
    ["fractional heads", { pighead: 2.5 }],
    ["negative base", { driverBase: -1 }],
    ["negative rate", { helperRate: -5 }],
    ["non-finite rate", { driverRate: Number.NaN }],
  ])("returns null for %s", (_label, override) => {
    expect(calculateLivestockPayout({ ...base, ...override })).toBeNull();
  });
});

describe("calculatePlatformPayout", () => {
  const base = {
    platformRate: 10_000,
    platformShare: 0.2,
    platformDriverRate: 0.17,
    platformHelperRate: 0.12,
    hasExtraHelper: false,
  };

  it("takes the platform's share off, then applies each role's percentage", () => {
    // 10,000 − 20% = 8,000 → driver 17%, helper 12%
    const result = calculatePlatformPayout(base)!;
    expect(result.driverPayout).toBeCloseTo(1360);
    expect(result.helperPayout).toBeCloseTo(960);
    expect(result.extraHelperPayout).toBe(0);
  });

  it("pays the extra helper at the helper percentage", () => {
    expect(calculatePlatformPayout({ ...base, hasExtraHelper: true })!.extraHelperPayout).toBeCloseTo(960);
  });

  it.each([
    ["a zero platform rate", { platformRate: 0 }],
    ["a share above 100%", { platformShare: 1.5 }],
    ["a negative driver percentage", { platformDriverRate: -0.1 }],
    ["a helper percentage above 100%", { platformHelperRate: 2 }],
  ])("returns null for %s", (_label, override) => {
    expect(calculatePlatformPayout({ ...base, ...override })).toBeNull();
  });
});

describe("calculateWeightPayout (Bounty)", () => {
  const rates = {
    helperRate: 2025,
    driverRate: 2475,
    sameDriverRate: 2250,
    newHelperRate: 2000,
    newDriverRate: 2300,
  };
  const base = {
    ...rates,
    driverExp: "oldbounty",
    helperExp: "oldbounty",
    driverAsHelper: false,
    samePerson: false,
    hasExtraHelper: false,
  };

  it("pays experienced crew the standard rates", () => {
    expect(calculateWeightPayout(base)).toEqual({
      driverPayout: 2475,
      helperPayout: 2025,
      extraHelperPayout: 0,
    });
  });

  it("pays inexperienced crew the new-bounty rates", () => {
    expect(
      calculateWeightPayout({ ...base, driverExp: "newbounty", helperExp: "newbounty" })
    ).toEqual({ driverPayout: 2300, helperPayout: 2000, extraHelperPayout: 0 });
  });

  it("treats a missing experience tag as experienced", () => {
    expect(calculateWeightPayout({ ...base, driverExp: null })?.driverPayout).toBe(2475);
  });

  it("uses the same-driver rate for both when the helper is also a driver", () => {
    expect(calculateWeightPayout({ ...base, driverAsHelper: true })).toEqual({
      driverPayout: 2250,
      helperPayout: 2250,
      extraHelperPayout: 0,
    });
  });

  it("pays only the driver when driver and helper are the same person", () => {
    expect(
      calculateWeightPayout({ ...base, driverAsHelper: true, samePerson: true })
    ).toEqual({ driverPayout: 2250, helperPayout: 0, extraHelperPayout: 0 });
  });

  it("pays the driver the normal rate when there is no helper", () => {
    expect(
      calculateWeightPayout({ ...base, hasHelper: false, driverAsHelper: true })
    ).toEqual({ driverPayout: 2475, helperPayout: 0, extraHelperPayout: 0 });
  });

  it("pays the extra helper by their own experience, never the same-driver rate", () => {
    const result = calculateWeightPayout({
      ...base,
      driverAsHelper: true,
      hasExtraHelper: true,
      extraHelperExp: "newbounty",
    });
    expect(result?.extraHelperPayout).toBe(2000);
  });

  it("returns null when any rate is negative or not a number", () => {
    expect(calculateWeightPayout({ ...base, newHelperRate: -1 })).toBeNull();
    expect(calculateWeightPayout({ ...base, driverRate: Number.POSITIVE_INFINITY })).toBeNull();
  });
});
