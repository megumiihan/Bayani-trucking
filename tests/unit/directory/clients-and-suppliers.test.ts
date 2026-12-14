/**
 * Client calculation types, TIN formatting and supplier lists
 * (lib/clients.ts, lib/clientDirectory.ts, lib/suppliers.ts).
 */
import { describe, expect, it } from "vitest";
import {
  clients,
  fromPrismaCalculationType,
  getClientById,
  getClientByName,
  isDestinationClient,
  isLivestockClient,
  isPlatformClient,
  isWeightClient,
  toPrismaCalculationType,
  type CalculationType,
} from "@/lib/clients";
import { formatTin } from "@/lib/clientDirectory";
import { sortSuppliers, supplierOptionLabel } from "@/lib/suppliers";

describe("calculation types", () => {
  it.each<CalculationType>(["Destination", "Weight", "Livestock", "Platform"])(
    "%s converts to the database enum and back",
    (type) => {
      expect(fromPrismaCalculationType(toPrismaCalculationType(type))).toBe(type);
    }
  );

  it("stores Livestock as ANIMAL_HEADCOUNT", () => {
    expect(toPrismaCalculationType("Livestock")).toBe("ANIMAL_HEADCOUNT");
  });
});

describe("client lookups", () => {
  it("finds clients by id and name", () => {
    expect(getClientById("CLI-PEPSI-001")?.name).toBe("Pepsi");
    expect(getClientByName("Charoen")?.calculationType).toBe("Livestock");
    expect(getClientByName("Unknown")).toBeUndefined();
  });

  it("classifies each built-in client by how it is paid", () => {
    expect(isDestinationClient("Pepsi")).toBe(true);
    expect(isDestinationClient("Bounty")).toBe(false);
    expect(isWeightClient("Bounty")).toBe(true);
    expect(isLivestockClient("Charoen")).toBe(true);
    expect(isPlatformClient("Mobers")).toBe(true);
  });

  it("accepts a client object as well as a name", () => {
    expect(isLivestockClient({ calculationType: "Livestock" })).toBe(true);
    expect(isPlatformClient({ calculationType: "Weight" })).toBe(false);
  });

  it("is false for a missing client", () => {
    expect(isWeightClient(null)).toBe(false);
    expect(isLivestockClient(undefined)).toBe(false);
    expect(isPlatformClient("")).toBe(false);
  });

  it("has unique client ids", () => {
    expect(new Set(clients.map((c) => c.id)).size).toBe(clients.length);
  });
});

describe("formatTin", () => {
  it("groups digits in threes plus the branch code", () => {
    expect(formatTin("000168541067")).toBe("000 168 541 067");
    expect(formatTin("009-837-423-00020")).toBe("009 837 423 00020");
    expect(formatTin("010346918")).toBe("010 346 918");
  });

  it("leaves non-numeric TINs as typed, tidying spaces", () => {
    expect(formatTin("  NV 671   326 610 00000 ")).toBe("NV 671 326 610 00000");
  });

  it("keeps blank as blank", () => {
    expect(formatTin("   ")).toBe("");
  });
});

describe("suppliers", () => {
  it("labels branches with their address", () => {
    expect(supplierOptionLabel({ name: "JL CLEAN FUEL", address: "TUGUEGARAO" })).toBe("JL CLEAN FUEL — TUGUEGARAO");
    expect(supplierOptionLabel({ name: "JL CLEAN FUEL", address: "" })).toBe("JL CLEAN FUEL");
  });

  it("sorts by name, then address, without changing the input", () => {
    const list = [
      { name: "B", address: "Z" },
      { name: "A", address: "Y" },
      { name: "B", address: "A" },
    ];
    expect(sortSuppliers(list)).toEqual([
      { name: "A", address: "Y" },
      { name: "B", address: "A" },
      { name: "B", address: "Z" },
    ]);
    expect(list[0]).toEqual({ name: "B", address: "Z" });
  });
});
