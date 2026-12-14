/**
 * What each client has been billed, has paid, and still owes
 * (lib/clientCollections.ts, summarizeBillablesByClient in lib/billableFilters.ts).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clientInitials,
  collectedBillableIds,
  daysSince,
  summarizeClientCollections,
  unpaidBillables,
} from "@/lib/clientCollections";
import { summarizeBillablesByClient } from "@/lib/billableFilters";
import { makeBillable, makeReceipt } from "../../helpers/factories";

const si1 = makeBillable({ id: "b1", totalInvoiceAmt: 11_200, withholdingTax: 200 }); // due 11,000
const si2 = makeBillable({ id: "b2", totalInvoiceAmt: 5_600, withholdingTax: 100 }); // due 5,500

const receiptForSi1 = makeReceipt({
  id: "or1",
  datePaid: "2026-12-05",
  collectionAmount: 11_000,
  items: [
    {
      id: "i1",
      billableId: "b1",
      invoiceNo: "SI-001",
      buyerName: "Pepsi",
      buyerAddress: "",
      vatRegNo: "",
      amountDue: 11_000,
      siDate: "2026-12-01",
    },
  ],
});

describe("paid / unpaid sales invoices", () => {
  it("collects the ids of invoices a receipt has paid", () => {
    expect(collectedBillableIds([receiptForSi1])).toEqual(new Set(["b1"]));
  });

  it("ignores receipt lines whose invoice was deleted", () => {
    const orphan = makeReceipt({ items: [{ ...receiptForSi1.items[0], billableId: null }] });
    expect(collectedBillableIds([orphan]).size).toBe(0);
  });

  it("lists invoices no receipt has paid", () => {
    expect(unpaidBillables([si1, si2], [receiptForSi1]).map((b) => b.id)).toEqual(["b2"]);
  });
});

describe("summarizeClientCollections", () => {
  it("adds up billed, collected and outstanding amounts", () => {
    expect(summarizeClientCollections([si1, si2], [receiptForSi1])).toEqual({
      billed: 16_500,
      collected: 11_000,
      outstanding: 5_500,
      invoiceCount: 2,
      unpaidCount: 1,
      receiptCount: 1,
      lastCollectedOn: "2026-12-05",
    });
  });

  it("reports the latest collection date", () => {
    const later = makeReceipt({ id: "or2", datePaid: "2026-12-10" });
    expect(summarizeClientCollections([], [later, receiptForSi1]).lastCollectedOn).toBe("2026-12-10");
  });

  it("is all zeros for a client with no activity", () => {
    expect(summarizeClientCollections([], [])).toMatchObject({
      billed: 0,
      collected: 0,
      outstanding: 0,
      lastCollectedOn: null,
    });
  });
});

describe("summarizeBillablesByClient", () => {
  it("groups billables and collections per client, sorted by name", () => {
    const summary = summarizeBillablesByClient(
      [
        makeBillable({ id: "b1", clientId: "c-pepsi", buyerName: "Pepsi", totalInvoiceAmt: 1_000 }),
        makeBillable({ id: "b2", clientId: "c-pepsi", buyerName: "Pepsi", totalInvoiceAmt: 500 }),
        makeBillable({ id: "b3", clientId: "c-bounty", buyerName: "Bounty", totalInvoiceAmt: 2_000 }),
      ],
      [makeReceipt({ clientId: "c-pepsi", clientName: "Pepsi", collectionAmount: 1_200 })]
    );
    expect(summary).toEqual([
      { clientId: "c-bounty", clientName: "Bounty", totalBillables: 2_000, totalCollections: 0, afterCollections: 2_000 },
      { clientId: "c-pepsi", clientName: "Pepsi", totalBillables: 1_500, totalCollections: 1_200, afterCollections: 300 },
    ]);
  });
});

describe("display helpers", () => {
  afterEach(() => vi.useRealTimers());

  it("counts whole days since a date, never negative", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-14T12:00:00+08:00"));
    expect(daysSince("2026-12-04")).toBe(10);
    expect(daysSince("2027-01-01")).toBe(0);
  });

  it("makes a two-letter monogram", () => {
    expect(clientInitials("Charoen Pokphand")).toBe("CP");
    expect(clientInitials("Pepsi")).toBe("PE");
    expect(clientInitials("L.C. Big Mak")).toBe("LC");
    expect(clientInitials("")).toBe("");
  });
});
