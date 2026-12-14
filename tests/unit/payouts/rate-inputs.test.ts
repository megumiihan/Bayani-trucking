/**
 * Parsing and validation of the numbers admins type in for livestock,
 * platform and weight-based clients (lib/livestock.ts, lib/platform.ts,
 * lib/weight.ts).
 */
import { describe, expect, it } from "vitest";
import { LIVESTOCK_MAX_HEADS, parsePighead } from "@/lib/livestock";
import {
  fractionToPercentInput,
  parsePercentToFraction,
  parsePlatformRate,
} from "@/lib/platform";
import {
  bountyExpLabel,
  isNewBountyExp,
  parseWeightKg,
  uniqueWeightRouteNames,
  weightTiersForRoute,
} from "@/lib/weight";

describe("parsePighead (livestock head count)", () => {
  it("accepts whole numbers from 1 to the max, as numbers or strings", () => {
    expect(parsePighead(1)).toBe(1);
    expect(parsePighead("50")).toBe(50);
    expect(parsePighead(LIVESTOCK_MAX_HEADS)).toBe(LIVESTOCK_MAX_HEADS);
  });

  it.each([0, -3, 1.5, LIVESTOCK_MAX_HEADS + 1, "abc", "", null, undefined])(
    "rejects %s",
    (value) => {
      expect(parsePighead(value as number | string | null | undefined)).toBeNull();
    }
  );
});

describe("platform rate inputs", () => {
  it("accepts a positive rate", () => {
    expect(parsePlatformRate(1500)).toBe(1500);
    expect(parsePlatformRate("99.5")).toBe(99.5);
  });

  it.each([0, -1, "x", null, Number.NaN])("rejects rate %s", (value) => {
    expect(parsePlatformRate(value)).toBeNull();
  });

  it("converts admin percents to stored fractions", () => {
    expect(parsePercentToFraction(20)).toBe(0.2);
    expect(parsePercentToFraction("12")).toBe(0.12);
    expect(parsePercentToFraction(0)).toBe(0);
    expect(parsePercentToFraction(100)).toBe(1);
  });

  it("rejects percents outside 0–100", () => {
    expect(parsePercentToFraction(-1)).toBeNull();
    expect(parsePercentToFraction(101)).toBeNull();
    expect(parsePercentToFraction("abc")).toBeNull();
  });

  it("shows stored fractions as clean percents", () => {
    expect(fractionToPercentInput(0.17)).toBe("17");
    expect(fractionToPercentInput(0.125)).toBe("12.5");
    expect(fractionToPercentInput(null)).toBe("");
  });
});

describe("weight (Bounty) inputs", () => {
  it("accepts any positive whole kg", () => {
    expect(parseWeightKg(2000)).toBe(2000);
    expect(parseWeightKg("3500")).toBe(3500);
  });

  it.each([0, -100, 2000.5, "heavy", null])("rejects weight %s", (value) => {
    expect(parseWeightKg(value)).toBeNull();
  });

  it("treats anything but oldbounty as a new (inexperienced) crew member", () => {
    expect(isNewBountyExp("newbounty")).toBe(true);
    expect(isNewBountyExp("oldbounty")).toBe(false);
    expect(isNewBountyExp(null)).toBe(false);
    expect(isNewBountyExp("")).toBe(false);
  });

  it("labels experience tags for display", () => {
    expect(bountyExpLabel("newbounty")).toBe("Bounty- inexperienced");
    expect(bountyExpLabel("oldbounty")).toBe("Bounty- experienced");
    expect(bountyExpLabel(undefined)).toBe("Bounty- experienced");
  });

  it("lists route names once and a route's tiers in ascending kg", () => {
    const routes = [
      { routeName: "A", weightKg: 4000 },
      { routeName: "A", weightKg: 2000 },
      { routeName: "A", weightKg: null },
      { routeName: "B", weightKg: 3000 },
    ];
    expect(uniqueWeightRouteNames(routes)).toEqual(["A", "B"]);
    expect(weightTiersForRoute(routes, "A")).toEqual([2000, 4000]);
  });
});
