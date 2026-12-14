/**
 * Sales leads: email templates, follow-up reminders and email checks
 * (lib/leads.ts).
 */
import { describe, expect, it } from "vitest";
import { fillTemplate, isFollowUpDue, isValidEmail, type LeadStatus } from "@/lib/leads";

describe("fillTemplate", () => {
  const lead = { contactPerson: "Ana Reyes", companyName: "Isabela Feeds", municipality: "Cauayan" };

  it("fills the known placeholders, with or without spaces", () => {
    expect(fillTemplate("Hi {{contactPerson}} of {{ companyName }} in {{municipality}}", lead)).toBe(
      "Hi Ana Reyes of Isabela Feeds in Cauayan"
    );
  });

  it("uses polite defaults for blank contact and town", () => {
    expect(fillTemplate("Dear {{contactPerson}}, {{municipality}}", { ...lead, contactPerson: " ", municipality: "" })).toBe(
      "Dear Sir/Ma'am, your area"
    );
  });

  it("leaves unknown placeholders untouched", () => {
    expect(fillTemplate("{{price}}", lead)).toBe("{{price}}");
  });
});

describe("isFollowUpDue", () => {
  const today = "2026-12-14";

  it("is due on or after the follow-up date", () => {
    expect(isFollowUpDue({ nextFollowUpAt: "2026-12-14", status: "CONTACTED" }, today)).toBe(true);
    expect(isFollowUpDue({ nextFollowUpAt: "2026-12-01", status: "NEW" }, today)).toBe(true);
    expect(isFollowUpDue({ nextFollowUpAt: "2026-12-15", status: "NEW" }, today)).toBe(false);
  });

  it("is never due without a date", () => {
    expect(isFollowUpDue({ nextFollowUpAt: "", status: "NEW" }, today)).toBe(false);
  });

  it.each<LeadStatus>(["WON", "LOST", "DO_NOT_CONTACT"])("is never due for a closed (%s) lead", (status) => {
    expect(isFollowUpDue({ nextFollowUpAt: "2026-01-01", status }, today)).toBe(false);
  });
});

describe("isValidEmail", () => {
  it.each(["ana@example.com", "a.b+c@sub.example.ph"])("accepts %s", (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each(["", "ana", "ana@", "ana@example", "an a@example.com"])("rejects %s", (email) => {
    expect(isValidEmail(email)).toBe(false);
  });
});
