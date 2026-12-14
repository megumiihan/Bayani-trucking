/**
 * PhilHealth and SSS number formatting and validation (lib/governmentIds.ts).
 */
import { describe, expect, it } from "vitest";
import { formatGovernmentId, normalizeGovernmentId } from "@/lib/governmentIds";

describe("formatGovernmentId", () => {
  it("formats PhilHealth as 2-9-1", () => {
    expect(formatGovernmentId("philhealth", "123456789012")).toBe("12-345678901-2");
  });

  it("formats SSS as 2-7-1", () => {
    expect(formatGovernmentId("sss", "3456789012")).toBe("34-5678901-2");
  });

  it("ignores existing dashes and spaces", () => {
    expect(formatGovernmentId("sss", "34 5678-901 2")).toBe("34-5678901-2");
  });

  it("formats a partly typed number as far as it goes", () => {
    expect(formatGovernmentId("philhealth", "1234")).toBe("12-34");
  });
});

describe("normalizeGovernmentId", () => {
  it("returns the formatted number when the digit count is right", () => {
    expect(normalizeGovernmentId("philhealth", "12-345678901-2")).toEqual({ ok: true, value: "12-345678901-2" });
  });

  it("treats a blank field as no number", () => {
    expect(normalizeGovernmentId("sss", "  ")).toEqual({ ok: true, value: null });
  });

  it("explains a wrong digit count", () => {
    expect(normalizeGovernmentId("sss", "12345")).toEqual({
      ok: false,
      error: "SSS number must have 10 digits.",
    });
    expect(normalizeGovernmentId("philhealth", "1234567890123")).toEqual({
      ok: false,
      error: "PhilHealth number must have 12 digits.",
    });
  });
});
