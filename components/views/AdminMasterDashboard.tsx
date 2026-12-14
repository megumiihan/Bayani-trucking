"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRole } from "@/context/RoleContext";
import {
  formatCurrency,
  sortShipmentsByDateDesc,
  type Employee,
  type Shipment,
} from "@/lib/mockData";
import {
  getDriverPayoutForShipment,
  getHelperPayoutForShipment,
  getShipmentExtraHelperPayout,
  getShipmentTotalPayout,
} from "@/lib/payout";
import { hasAssignedHelper } from "@/lib/calculations";
import {
  defaultShipmentFilters,
  describeDateRange,
  filterShipments,
  filterShipmentsInScope,
  filtersToSearchParams,
  getActiveFilterChips,
  getUniqueClients,
  hasActiveFilters,
  parseFiltersFromSearchParams,
  type ShipmentFilters,
  type StatusFilter,
} from "@/lib/shipmentFilters";
import { exportShipmentsToExcel } from "@/lib/exportShipments";
import {
  approveShipments,
  setShipmentSecretaryApproval,
  deleteShipment,
  setShipmentApproval,
  toggleShipmentFlag,
  unapproveShipments,
  updateShipment,
  type UpdateShipmentInput,
} from "@/lib/actions/shipment";
import type { Client } from "@/lib/clients";
import { getUserDisplayName } from "@/lib/mockUsers";
import type { Truck } from "@/lib/trucks";
import type { DestinationRouteRate } from "@/lib/rates";
import ShipmentFiltersBar from "@/components/admin/ShipmentFiltersBar";
import ShipmentRowActions, { FlagIcon } from "@/components/admin/ShipmentRowActions";
import DeleteShipmentModal from "@/components/admin/DeleteShipmentModal";
import EditShipmentModal from "@/components/admin/EditShipmentModal";
import ApproveAllModal from "@/components/admin/ApproveAllModal";
import ApprovalQueueStrip from "@/components/admin/ApprovalQueueStrip";
import ActionStatus, { useActionStatus } from "@/components/ui/ActionStatus";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";

interface AdminMasterDashboardProps {
  initialShipments: Shipment[];
  employees: Employee[];
  trucks: Truck[];
  lookupClients: Client[];
  routes: DestinationRouteRate[];
}

const shipmentDateFormatter = new Intl.DateTimeFormat("en-PH", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

function formatShipmentDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return shipmentDateFormatter.format(new Date(year, month - 1, day));
}

export default function AdminMasterDashboard({
  initialShipments,
  employees,
  trucks,
  lookupClients,
  routes,
}: AdminMasterDashboardProps) {
  const { role, isStaffView } = useRole();
  // Secretaries edit, flag and pre-approve, but don't approve, delete or see totals.
  const isAdminView = role === "admin";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [shipments, setShipments] = useState(initialShipments);
  const [filters, setFilters] = useState<ShipmentFilters>(() =>
    parseFiltersFromSearchParams(searchParams)
  );
  const [editingShipment, setEditingShipment] = useState<Shipment | null>(null);
  const [deletingShipment, setDeletingShipment] = useState<Shipment | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [flaggingId, setFlaggingId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [approveAllOpen, setApproveAllOpen] = useState(false);
  const { message: statusMessage, show: showStatus, dismiss: dismissStatus } =
    useActionStatus();

  useEffect(() => {
    setShipments(initialShipments);
  }, [initialShipments]);

  useEffect(() => {
    setFilters(parseFiltersFromSearchParams(searchParams));
  }, [searchParams]);

  const handleSelectStatus = (status: StatusFilter) =>
    handleFiltersChange({ ...filters, status });

  const handleFiltersChange = (next: ShipmentFilters) => {
    setFilters(next);
    const params = filtersToSearchParams(next);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const clients = useMemo(() => getUniqueClients(shipments), [shipments]);

  const filteredShipments = useMemo(() => {
    const filtered = filterShipments(shipments, filters);
    return sortShipmentsByDateDesc(filtered);
  }, [shipments, filters]);

  // The to-do strip and payout figure measure the date range and scope
  // filters, ignoring status, so picking "flagged" doesn't zero the others.
  const scopedShipments = useMemo(
    () => filterShipmentsInScope(shipments, filters),
    [shipments, filters]
  );

  const queue = useMemo(() => {
    let flagged = 0;
    let awaiting = 0;
    let preApproved = 0;
    let payouts = 0;
    for (const s of scopedShipments) {
      if (s.flagged) flagged += 1;
      if (!s.approved) {
        awaiting += 1;
        if (s.secretaryApproved) preApproved += 1;
      }
      payouts += getShipmentTotalPayout(s);
    }
    return { flagged, awaiting, preApproved, payouts };
  }, [scopedShipments]);

  const pendingShipments = useMemo(
    () => filteredShipments.filter((s) => !s.approved),
    [filteredShipments]
  );
  const pendingApprovalCount = pendingShipments.length;

  const scopeLabel = useMemo(() => {
    const parts = getActiveFilterChips(filters, () => {}).map((chip) =>
      chip.id === "duration" ? chip.label.replace(/^Date: /, "") : chip.label
    );
    if (filters.dateDuration === "all") parts.unshift("all time");
    return parts.join(" · ");
  }, [filters]);

  const setApprovedLocally = (ids: string[], approved: boolean) => {
    const idSet = new Set(ids);
    setShipments((current) =>
      current.map((entry) => (idSet.has(entry.id) ? { ...entry, approved } : entry))
    );
  };

  const handleToggleFlag = async (id: string) => {
    if (flaggingId) return;
    const label = shipmentLabel(shipments.find((s) => s.id === id));

    setFlaggingId(id);
    const result = await toggleShipmentFlag(id);
    setFlaggingId(null);

    if (!result.success) {
      showStatus({
        tone: "error",
        text: `Couldn't change the flag on ${label}. ${result.error}`,
        action: { label: "Retry", onClick: () => void handleToggleFlag(id) },
      });
      return;
    }

    setShipments((current) =>
      current.map((shipment) =>
        shipment.id === id ? withLogger(result.shipment, shipment) : shipment
      )
    );
    showStatus({
      tone: "success",
      text: result.shipment.flagged ? `Flagged ${label}.` : `Removed the flag from ${label}.`,
    });
  };

  const setPreApproval = (id: string, next: boolean) => {
    const label = shipmentLabel(shipments.find((s) => s.id === id));
    const setLocal = (value: boolean) =>
      setShipments((current) =>
        current.map((entry) => (entry.id === id ? { ...entry, secretaryApproved: value } : entry))
      );
    setLocal(next);
    void setShipmentSecretaryApproval([id], next).then((result) => {
      if (!result.success) {
        setLocal(!next);
        showStatus({
          tone: "error",
          text: `Couldn't ${next ? "pre-approve" : "remove pre-approval from"} ${label}. ${result.error}`,
          action: { label: "Retry", onClick: () => setPreApproval(id, next) },
        });
        return;
      }
      showStatus({
        tone: "success",
        text: next ? `Pre-approved ${label}.` : `Removed pre-approval from ${label}.`,
      });
    });
  };

  const handleTogglePreApproval = (id: string) => {
    const shipment = shipments.find((entry) => entry.id === id);
    if (!shipment || shipment.approved) return;
    setPreApproval(id, !shipment.secretaryApproved);
  };

  const setApproval = (id: string, next: boolean) => {
    const label = shipmentLabel(shipments.find((s) => s.id === id));
    setApprovedLocally([id], next);

    void setShipmentApproval(id, next).then((result) => {
      if (!result.success) {
        setApprovedLocally([id], !next);
        showStatus({
          tone: "error",
          text: `Couldn't ${next ? "approve" : "unapprove"} ${label}. ${result.error}`,
          action: { label: "Retry", onClick: () => setApproval(id, next) },
        });
        return;
      }

      setShipments((current) =>
        current.map((entry) =>
          entry.id === id ? withLogger(result.shipment, entry) : entry
        )
      );
      showStatus({
        tone: "success",
        text: next ? `Approved ${label}.` : `Moved ${label} back to pending.`,
      });
    });
  };

  const handleToggleApproval = (id: string) => {
    const shipment = shipments.find((entry) => entry.id === id);
    if (!shipment) return;
    setApproval(id, !shipment.approved);
  };

  const undoBulkApprove = (ids: string[]) => {
    setApprovedLocally(ids, false);
    void unapproveShipments(ids).then((result) => {
      if (!result.success) {
        setApprovedLocally(ids, true);
        showStatus({
          tone: "error",
          text: `Couldn't undo the approval. ${plural(ids.length, "shipment is", "shipments are")} still approved. ${result.error}`,
          action: { label: "Retry", onClick: () => undoBulkApprove(ids) },
        });
        return;
      }
      showStatus({
        tone: "success",
        text: `Undone. ${plural(ids.length, "shipment is", "shipments are")} pending again.`,
      });
    });
  };

  const runBulkApprove = (ids: string[]) => {
    if (ids.length === 0) return;
    setApprovedLocally(ids, true);

    void approveShipments(ids).then((result) => {
      if (!result.success) {
        setApprovedLocally(ids, false);
        showStatus({
          tone: "error",
          text: `Couldn't approve ${plural(ids.length, "shipment", "shipments")}. Nothing was changed. ${result.error}`,
          action: { label: "Retry", onClick: () => runBulkApprove(ids) },
        });
        return;
      }
      showStatus({
        tone: "success",
        text: `Approved ${plural(ids.length, "shipment", "shipments")}.`,
        action: { label: "Undo", onClick: () => undoBulkApprove(ids) },
      });
    });
  };

  const handleConfirmApproveAll = (ids: string[]) => {
    setApproveAllOpen(false);
    runBulkApprove(ids);
  };

  const handleUpdateShipment = async (
    id: string,
    updates: UpdateShipmentInput
  ) => {
    const result = await updateShipment(id, updates);

    if (result.success) {
      setShipments((current) =>
        current.map((shipment) =>
          shipment.id === id ? withLogger(result.shipment, shipment) : shipment
        )
      );
      return { success: true as const };
    }

    return { success: false as const, error: result.error };
  };

  const handleDeleteShipment = async (id: string) => {
    if (isDeleting) return;

    setIsDeleting(true);
    setDeleteError(null);
    const result = await deleteShipment(id);
    setIsDeleting(false);

    if (!result.success) {
      setDeleteError(result.error);
      return;
    }

    setShipments((current) => current.filter((shipment) => shipment.id !== id));
    setDeletingShipment(null);
  };

  const handleExport = async () => {
    if (isExporting || filteredShipments.length === 0) return;
    setIsExporting(true);
    try {
      exportShipmentsToExcel(filteredShipments, employees);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isStaffView) {
    return (
      <div className="card-surface rounded-2xl border-amber-200 bg-amber-50 p-8 text-center">
        <p className="font-semibold text-amber-900">Admin access required</p>
        <p className="mt-2 text-sm text-amber-800">
          Switch to Admin view using the role toggle in the navbar.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="sr-only">Master Dashboard</h1>

      <ApprovalQueueStrip
        mode={isAdminView ? "admin" : "secretary"}
        flaggedCount={queue.flagged}
        awaitingCount={queue.awaiting}
        preApprovedCount={queue.preApproved}
        activeStatus={filters.status}
        onSelectStatus={handleSelectStatus}
        scopeCount={scopedShipments.length}
        totalPayouts={isAdminView ? queue.payouts : undefined}
        rangeLabel={describeDateRange(filters)}
        scopeNarrowed={hasActiveFilters({ ...filters, status: "all", dateDuration: "all" })}
      />

      <ShipmentFiltersBar
        filters={filters}
        clients={clients}
        onChange={handleFiltersChange}
      />

      <section className="card-surface overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Shipment Log
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {filteredShipments.length} of {shipments.length} shipment
              {shipments.length === 1 ? "" : "s"} shown
            </p>
          </div>
          <div className="flex flex-col gap-1.5 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            {isAdminView && pendingApprovalCount > 0 && (
              <button
                type="button"
                onClick={() => setApproveAllOpen(true)}
                aria-haspopup="dialog"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 shadow-sm transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                </svg>
                Approve all ({pendingApprovalCount})…
              </button>
            )}
            {isAdminView && (
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting || filteredShipments.length === 0}
              aria-describedby="export-includes"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isExporting ? (
                <>
                  <span className="h-4 w-4 animate-spin motion-reduce:animate-none rounded-full border-2 border-white/30 border-t-white" />
                  Exporting…
                </>
              ) : (
                <>
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12M12 16.5V3" />
                  </svg>
                  Export to Excel
                </>
              )}
            </button>
            )}
          </div>
          {isAdminView && (
            <p id="export-includes" className="text-xs text-slate-500 sm:text-right">
              Export includes a salary slip for each driver and helper
              <span className="text-slate-400"> · </span>
              {scopeLabel}
            </p>
          )}
          </div>
        </div>

        {shipments.length === 0 ? (
          <EmptyState
            icon={
              <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
              </svg>
            }
            title="No shipments yet"
            description="Once drivers and helpers start logging deliveries, they will show up here with payouts, flags, and approval status."
            action={
              <Link
                href="/employee/shipments/new"
                className="inline-flex rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-800"
              >
                Record first shipment
              </Link>
            }
          />
        ) : filteredShipments.length === 0 ? (
          <EmptyState
            icon={
              <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
            }
            title="No shipments match your filters"
            description="Try clearing a filter or broadening the date range to see more results."
            action={
              <button
                type="button"
                onClick={() => handleFiltersChange(defaultShipmentFilters)}
                className="inline-flex rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                Clear all filters
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm">
                <tr className="border-b border-slate-200">
                  {[
                    "Actions",
                    "Date",
                    "Plate",
                    "Client",
                    "Shipment",
                    "Route",
                    "Driver",
                    "Helper",
                    "Extra",
                    "Uploaded",
                    "Remarks",
                  ].map((col) => (
                    <th
                      key={col}
                      className="whitespace-nowrap px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 first:pl-6 last:pr-6"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredShipments.map((shipment) => (
                  <MasterTableRow
                    key={shipment.id}
                    shipment={shipment}
                    isFlagging={flaggingId === shipment.id}
                    onToggleFlag={() => handleToggleFlag(shipment.id)}
                    onToggleApprove={() =>
                      isAdminView
                        ? handleToggleApproval(shipment.id)
                        : handleTogglePreApproval(shipment.id)
                    }
                    mode={isAdminView ? "admin" : "secretary"}
                    onEdit={() => setEditingShipment(shipment)}
                    onDelete={() => {
                      setDeleteError(null);
                      setDeletingShipment(shipment);
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <EditShipmentModal
        shipment={editingShipment}
        employees={employees}
        trucks={trucks}
        clients={lookupClients}
        routes={routes}
        onClose={() => setEditingShipment(null)}
        onSave={handleUpdateShipment}
        mode={isAdminView ? "admin" : "secretary"}
      />

      <DeleteShipmentModal
        shipment={deletingShipment}
        isDeleting={isDeleting}
        error={deleteError}
        onClose={() => {
          if (isDeleting) return;
          setDeletingShipment(null);
          setDeleteError(null);
        }}
        onConfirm={handleDeleteShipment}
      />

      {isAdminView && (
        <ApproveAllModal
          open={approveAllOpen}
          pending={pendingShipments}
          scopeLabel={scopeLabel}
          onClose={() => setApproveAllOpen(false)}
          onConfirm={handleConfirmApproveAll}
        />
      )}

      <ActionStatus message={statusMessage} onDismiss={dismissStatus} />
    </div>
  );
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** How a single shipment is named in status messages. */
function shipmentLabel(shipment: Shipment | undefined) {
  return shipment?.shipmentNumber
    ? `shipment ${shipment.shipmentNumber}`
    : "the shipment";
}

function MasterTableRow({
  shipment,
  isFlagging,
  onToggleFlag,
  onToggleApprove,
  mode,
  onEdit,
  onDelete,
}: {
  shipment: Shipment;
  isFlagging: boolean;
  mode: "admin" | "secretary";
  onToggleFlag: () => void;
  onToggleApprove: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const driverRate = getDriverPayoutForShipment(
    shipment.farthestRoute,
    shipment.client,
    shipment.distanceBand,
    shipment
  );
  const helperRate = getHelperPayoutForShipment(
    shipment.farthestRoute,
    shipment.client,
    shipment.distanceBand,
    shipment
  );
  const extraHelperRate = getShipmentExtraHelperPayout(shipment);
  const hasHelper = hasAssignedHelper(shipment.helper);

  // Row tint carries approval state: amber = flagged (flag wins),
  // green = approved, grey = not approved yet (pending or pre-approved;
  // the pill tells those two apart).
  const status = shipment.approved
    ? "approved"
    : shipment.secretaryApproved
      ? "preapproved"
      : "pending";
  const rowTone = shipment.flagged
    ? "bg-amber-50/70 hover:bg-amber-50"
    : status === "approved"
      ? "bg-emerald-50/70 hover:bg-emerald-50"
      : "bg-slate-100/70 hover:bg-slate-100";

  return (
    <tr className={`group transition-colors ${rowTone}`}>
      <td className="whitespace-nowrap px-4 py-3.5 first:pl-6">
        <ShipmentRowActions
          shipment={shipment}
          isFlagging={isFlagging}
          onEdit={onEdit}
          onToggleApprove={onToggleApprove}
          onToggleFlag={onToggleFlag}
          mode={mode}
          onDelete={onDelete}
        />
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
        {formatShipmentDate(shipment.date)}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">
        {shipment.plateNumber}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-slate-900">{shipment.client}</span>
          {status === "pending" && (
            <StatusPill
              label="Pending"
              className="border-slate-300 bg-white text-slate-700"
              dot="bg-slate-500"
            />
          )}
          {status === "preapproved" && (
            <StatusPill
              label="Pre-approved"
              className="border-yellow-300 bg-yellow-100 text-yellow-800"
              dot="bg-yellow-500"
            />
          )}
          {shipment.flagged && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold leading-5 text-amber-800">
              <FlagIcon filled className="h-3 w-3" />
              Flagged
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3.5">
        <p className="font-mono text-xs font-semibold text-slate-900">
          {shipment.shipmentNumber}
        </p>
        <p className="font-mono text-xs text-slate-500">{shipment.waybillNumber}</p>
      </td>
      <td className="max-w-[10rem] px-4 py-3.5 text-slate-700">
        <p className="truncate" title={shipment.farthestRoute}>
          {shipment.farthestRoute}
        </p>
        {shipment.pigheadCount != null && (
          <p className="text-xs text-slate-500">{shipment.pigheadCount} heads</p>
        )}
        {shipment.platformRate != null && (
          <p className="text-xs text-slate-500">
            {formatCurrency(shipment.platformRate)}
          </p>
        )}
        {shipment.weightKg != null && (
          <p className="text-xs text-slate-500">{shipment.weightKg} kg</p>
        )}
      </td>
      <td className="px-4 py-3.5">
        <p className="font-medium text-slate-900">{shipment.driver}</p>
        <p className="text-xs font-mono tabular-nums text-brand-700">
          {formatCurrency(driverRate)}
        </p>
      </td>
      <td className="px-4 py-3.5">
        {hasHelper ? (
          <>
            <p className="font-medium text-slate-900">{shipment.helper}</p>
            <p className="text-xs font-mono tabular-nums text-emerald-700">
              {formatCurrency(helperRate)}
            </p>
          </>
        ) : (
          <span className="text-slate-300" aria-label="No helper">—</span>
        )}
      </td>
      <td className="px-4 py-3.5">
        {shipment.extraHelper ? (
          <>
            <span title={shipment.extraHelperNote ?? undefined} className="inline-flex cursor-help">
              <Badge label={shipment.extraHelper} className="bg-violet-100 text-violet-800" />
            </span>
            <p className="mt-0.5 text-xs font-mono tabular-nums text-violet-700">
              {formatCurrency(extraHelperRate)}
            </p>
          </>
        ) : (
          <span className="text-slate-300" aria-label="No extra helper">—</span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
        <p className="font-medium text-slate-900">
          {shipment.uploadedByName ?? getUserDisplayName(shipment.uploadedByUserId)}
        </p>
      </td>
      {shipment.flagged ? (
        // A flagged row's Remarks is its reason: show all of it, wrapped.
        <td className="min-w-[12rem] max-w-[18rem] px-4 py-3.5 last:pr-6">
          {shipment.remarks?.trim() ? (
            <p className="whitespace-pre-line break-words text-amber-900">
              {shipment.remarks}
            </p>
          ) : (
            <p className="text-xs text-amber-800">
              No reason yet. Add one in Remarks with Edit.
            </p>
          )}
        </td>
      ) : (
        <td
          className="max-w-[8rem] truncate px-4 py-3.5 text-slate-500 last:pr-6"
          title={shipment.remarks || undefined}
        >
          {shipment.remarks || "—"}
        </td>
      )}
    </tr>
  );
}

function StatusPill({
  label,
  className,
  dot,
}: {
  label: string;
  className: string;
  dot: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-5 ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}

/** Server results don't carry the logger's name; keep the one already loaded. */
function withLogger(next: Shipment, previous: Shipment): Shipment {
  return { ...next, uploadedByName: next.uploadedByName ?? previous.uploadedByName };
}
