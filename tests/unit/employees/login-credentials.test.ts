/**
 * Employee login emails/passwords and the encryption that lets an admin look
 * a forgotten password up (lib/employeeAccounts.ts, lib/credentialCrypto.ts).
 * Only the pure helpers are tested; nothing here talks to Supabase.
 */
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptPassword, encryptPassword } from "@/lib/credentialCrypto";
import { EMAIL_DOMAIN, makeEmail, makePassword } from "@/lib/employeeAccounts";

describe("makeEmail", () => {
  it("uses the lower-cased first name", () => {
    expect(makeEmail("Juan Dela Cruz", new Set())).toBe(`juan@${EMAIL_DOMAIN}`);
  });

  it("adds a number when the first name is taken, and reserves the result", () => {
    const taken = new Set([`juan@${EMAIL_DOMAIN}`]);
    expect(makeEmail("Juan Santos", taken)).toBe(`juan2@${EMAIL_DOMAIN}`);
    expect(makeEmail("Juan Reyes", taken)).toBe(`juan3@${EMAIL_DOMAIN}`);
    expect(taken.has(`juan3@${EMAIL_DOMAIN}`)).toBe(true);
  });

  it("drops non-letters, and uses 'driver' when nothing is left", () => {
    expect(makeEmail("Ma. Theresa", new Set())).toBe(`ma@${EMAIL_DOMAIN}`);
    expect(makeEmail("   ", new Set())).toBe(`driver@${EMAIL_DOMAIN}`);
  });
});

describe("makePassword", () => {
  it("is an animal name and a four-digit number", () => {
    for (let i = 0; i < 20; i += 1) {
      expect(makePassword()).toMatch(/^[A-Z][a-z]+-\d{4}$/);
    }
  });
});

describe("password encryption", () => {
  beforeEach(() => {
    vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("decrypts back to the original password", () => {
    expect(decryptPassword(encryptPassword("Tamaraw-1234"))).toBe("Tamaraw-1234");
  });

  it("produces different ciphertext each time (random IV)", () => {
    expect(encryptPassword("same")).not.toBe(encryptPassword("same"));
  });

  it("rejects tampered ciphertext", () => {
    const [iv, tag, data] = encryptPassword("Tamaraw-1234").split(":");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 0xff;
    expect(() => decryptPassword([iv, tag, flipped.toString("base64")].join(":"))).toThrow();
  });

  it("rejects a malformed stored value", () => {
    expect(() => decryptPassword("not-encrypted")).toThrow("malformed");
  });

  it("refuses to run without a key", () => {
    vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", "");
    expect(() => encryptPassword("x")).toThrow("CREDENTIALS_ENCRYPTION_KEY missing");
  });

  it("refuses a key of the wrong length", () => {
    vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", randomBytes(16).toString("base64"));
    expect(() => encryptPassword("x")).toThrow("must be 32 bytes");
  });
});
