// xlsx-js-style is a drop-in fork of SheetJS that keeps cell styles (bold etc.)
// when writing; the community "xlsx" build silently drops them.
import * as XLSX from "xlsx-js-style";
import type { Employee, Shipment } from "./mockData";
import {
  type EmployeeShipmentEntry,
  getEmployeeShipmentEntries,
  getShipmentTotalPayout,
  getDriverPayoutForShipment,
  getHelperPayoutForShipment,
  getExtraHelperPayoutForShipment,
} from "./payout";

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, "").slice(0, 31);
}

function shipmentToMasterRow(shipment: Shipment) {
  return {
    Flagged: shipment.flagged ? "Yes" : "No",
    Approved: shipment.approved ? "Yes" : "No",
    Date: shipment.date,
    "Plate #": shipment.plateNumber,
    Client: shipment.client,
    "Shipment #": shipment.shipmentNumber,
    "Client #": shipment.clientNumber,
    "Waybill #": shipment.waybillNumber,
    "Pig heads": shipment.pigheadCount ?? "",
    "Platform rate": shipment.platformRate ?? "",
    KG: shipment.weightKg ?? "",
    "Farthest Route": shipment.distanceBand
      ? `${shipment.farthestRoute} (${shipment.distanceBand})`
      : shipment.farthestRoute,
    Driver: shipment.driver,
    "Driver Rate": getDriverPayoutForShipment(
      shipment.farthestRoute,
      shipment.client,
      shipment.distanceBand,
      shipment
    ),
    Helper: shipment.helper,
    "Helper Rate": getHelperPayoutForShipment(
      shipment.farthestRoute,
      shipment.client,
      shipment.distanceBand,
      shipment
    ),
    "Extra Helper": shipment.extraHelper ?? "",
    "Extra Helper Rate": shipment.extraHelper
      ? getExtraHelperPayoutForShipment(
          shipment.farthestRoute,
          shipment.client,
          shipment.distanceBand,
          shipment
        )
      : 0,
    "Extra Helper Note": shipment.extraHelperNote ?? "",
    Remarks: shipment.remarks,
    "Payout Status": shipment.payoutStatus,
    "Total Payout": getShipmentTotalPayout(shipment),
  };
}

const slipDateFormatter = new Intl.DateTimeFormat("en-PH", {
  year: "numeric",
  month: "long",
  day: "numeric",
});

function formatSlipDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return slipDateFormatter.format(new Date(year, month - 1, day));
}

function localIsoDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const SLIP_HEADERS = [
  "Date",
  "Shipment #",
  "Waybill #",
  "Client",
  "Route",
  "Role",
  "Payout",
  "Remarks",
] as const;

/** One salary-slip tab: name top-left, date top-right, then the shipment lines. */
function buildSalarySlipSheet(
  employeeName: string,
  entries: EmployeeShipmentEntry[],
  exportDate: string
) {
  const lastCol = SLIP_HEADERS.length - 1;
  const blankRow = () => SLIP_HEADERS.map(() => "" as string | number);

  const dates = entries.map((entry) => entry.shipment.date).sort();
  const period =
    dates[0] === dates[dates.length - 1]
      ? formatSlipDate(dates[0])
      : `${formatSlipDate(dates[0])} – ${formatSlipDate(dates[dates.length - 1])}`;

  const titleRow = blankRow();
  titleRow[0] = employeeName.toUpperCase();
  titleRow[lastCol] = `Date: ${formatSlipDate(exportDate)}`;

  const periodRow = blankRow();
  periodRow[lastCol] = `Period: ${period}`;

  const lineRows = entries.map((entry) => [
    entry.shipment.date,
    entry.shipment.shipmentNumber,
    entry.shipment.waybillNumber,
    entry.shipment.client,
    entry.shipment.farthestRoute,
    entry.role,
    entry.payout,
    entry.shipment.remarks,
  ]);

  const totalRow = blankRow();
  totalRow[5] = "TOTAL";
  totalRow[6] = entries.reduce((sum, entry) => sum + entry.payout, 0);

  const sheet = XLSX.utils.aoa_to_sheet([
    titleRow,
    periodRow,
    blankRow(),
    [...SLIP_HEADERS],
    ...lineRows,
    blankRow(),
    totalRow,
  ]);

  // Employee name in A1: bold and slightly larger, like a slip heading.
  if (sheet.A1) sheet.A1.s = { font: { bold: true, sz: 14 } };

  sheet["!cols"] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 18 },
    { wch: 22 },
    { wch: 10 },
    { wch: 12 },
    { wch: 34 },
  ];

  return sheet;
}

export function exportShipmentsToExcel(
  shipments: Shipment[],
  employees: Employee[]
) {
  const workbook = XLSX.utils.book_new();

  const masterRows = shipments.map(shipmentToMasterRow);
  const masterSheet = XLSX.utils.json_to_sheet(masterRows);
  XLSX.utils.book_append_sheet(workbook, masterSheet, "All Shipments");

  const exportDate = localIsoDate(new Date());
  const activeEmployees = employees
    .filter((e) => e.isActive !== false && e.tenureStatus !== "inactive")
    .sort((a, b) => a.name.localeCompare(b.name));

  const usedSheetNames = new Set(["all shipments"]);

  for (const employee of activeEmployees) {
    const entries = getEmployeeShipmentEntries(shipments, employee.name);
    if (entries.length === 0) continue;

    // Excel sheet names must be unique and ≤31 chars; de-duplicate if two
    // employees sanitize to the same name.
    const baseName = sanitizeSheetName(employee.name) || "Employee";
    let sheetName = baseName;
    for (let n = 2; usedSheetNames.has(sheetName.toLowerCase()); n++) {
      const suffix = ` (${n})`;
      sheetName = baseName.slice(0, 31 - suffix.length) + suffix;
    }
    usedSheetNames.add(sheetName.toLowerCase());

    XLSX.utils.book_append_sheet(
      workbook,
      buildSalarySlipSheet(employee.name, entries.slice().reverse(), exportDate),
      sheetName
    );
  }

  const fileName = `bayani-shipments-${exportDate}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}
