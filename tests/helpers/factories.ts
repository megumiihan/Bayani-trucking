/**
 * Small builders for test data. Each returns a valid object with sensible
 * defaults; pass only the fields a test cares about.
 */
import type { BillableUi, CollectionReceiptUi } from "@/lib/bookkeeping";
import type { ExpenseUi } from "@/lib/expenses";
import type { SalaryPaymentUi } from "@/lib/mappers/salaryPayment";
import type { Shipment } from "@/lib/mockData";
import type { MaintenanceConfig } from "@/lib/truckMaintenance";

export function makeShipment(overrides: Partial<Shipment> = {}): Shipment {
  return {
    id: "shp-1",
    date: "2026-12-10",
    plateNumber: "CCR 4635",
    truckId: "trk-003",
    client: "Pepsi",
    shipmentNumber: "SN-1001",
    clientNumber: "CN-1",
    waybillNumber: "WB-5001",
    farthestRoute: "ILAGAN CITY, ISABELA",
    distanceBand: "1-120KM",
    driver: "Juan Dela Cruz",
    helper: "Pedro Santos",
    extraHelper: null,
    extraHelperNote: null,
    remarks: "",
    payoutStatus: "Pending",
    flagged: false,
    approved: true,
    uploadedByUserId: "user-1",
    ...overrides,
  };
}

export function makePayment(overrides: Partial<SalaryPaymentUi> = {}): SalaryPaymentUi {
  return {
    id: "pay-1",
    employeeId: "emp-1",
    amount: 500,
    paidAt: "2026-12-12",
    note: null,
    createdById: "user-admin",
    createdByName: "Admin",
    ...overrides,
  };
}

export function makeBillable(overrides: Partial<BillableUi> = {}): BillableUi {
  return {
    id: "bill-1",
    date: "2026-12-01",
    invoiceNo: "SI-001",
    vatRegNo: "000 168 541 067",
    buyerName: "Pepsi",
    buyerAddress: "Cauayan City",
    clientId: "client-pepsi",
    totalInvoiceAmt: 11200,
    taxableAmt: 10000,
    outputTax: 1200,
    withholdingTax: 200,
    totalTax: 1400,
    vatDeduction: true,
    withholdingTaxDeduction: true,
    createdByName: "Admin",
    ...overrides,
  };
}

export function makeReceipt(
  overrides: Partial<CollectionReceiptUi> = {}
): CollectionReceiptUi {
  return {
    id: "or-1",
    datePaid: "2026-12-05",
    orNumber: "OR-001",
    collectionAmount: 11000,
    paymentDetails: "Check",
    whoPaid: "Pepsi AP",
    whoReceived: "Admin",
    clientId: "client-pepsi",
    clientName: "Pepsi",
    createdByName: "Admin",
    items: [],
    ...overrides,
  };
}

export function makeExpense(overrides: Partial<ExpenseUi> = {}): ExpenseUi {
  return {
    id: "exp-1",
    date: "2026-12-03",
    category: "FUEL",
    amount: 1120,
    address: "Cauayan Petron",
    invoiceNo: "INV-77",
    vatRegNo: "122 651 054 00000",
    vatPurchase: 1000,
    inputTax: 1120,
    description: "Diesel",
    flagged: false,
    reimbursed: false,
    credit: false,
    employeeId: null,
    employeeName: null,
    truckId: null,
    truckLabel: null,
    createdByName: "Admin",
    ...overrides,
  };
}

/** A tiny maintenance setup: one mandatory, one optional, one reefer-only type. */
export function makeMaintenanceConfig(): MaintenanceConfig {
  return {
    types: [
      { key: "OIL_CHANGE", label: "Change oil", intervalMonths: 3, mandatory: true, reeferOnly: false, archived: false },
      { key: "TIRES", label: "Tires", intervalMonths: 6, mandatory: false, reeferOnly: false, archived: false },
      { key: "REEFER", label: "Reefer service", intervalMonths: 6, mandatory: true, reeferOnly: true, archived: false },
      { key: "REPAIR", label: "Repair", intervalMonths: null, mandatory: false, reeferOnly: false, archived: false },
    ],
    checkItems: [
      { key: "brakes", label: "Brakes", reeferOnly: false, archived: false },
      { key: "lights", label: "Lights", reeferOnly: false, archived: false },
      { key: "old", label: "Removed item", reeferOnly: false, archived: true },
    ],
  };
}
