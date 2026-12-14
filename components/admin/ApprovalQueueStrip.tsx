"use client";

import type { ReactNode } from "react";
import { formatCurrency } from "@/lib/mockData";
import type { StatusFilter } from "@/lib/shipmentFilters";

type QueueStatus = Extract<StatusFilter, "flagged" | "pending" | "preapproved">;

interface ApprovalQueueStripProps {
  mode: "admin" | "secretary";
  flaggedCount: number;
  /** Every shipment not yet approved, pre-approved ones included. */
  awaitingCount: number;
  preApprovedCount: number;
  activeStatus: StatusFilter;
  onSelectStatus: (status: StatusFilter) => void;
  /** Shipments in the current date range and scope filters, any status. */
  scopeCount: number;
  /** Admin only: crew payouts for the same scope. */
  totalPayouts?: number;
  /** e.g. "this week", "all time", "2026-12-01 – 2026-12-14". */
  rangeLabel: string;
  /** True when client, search or extra-helper filters also narrow the scope. */
  scopeNarrowed: boolean;
}

const tones: Record<
  QueueStatus,
  { idle: string; pressed: string; count: string; icon: string; detail: string }
> = {
  flagged: {
    // Deeper orange-amber than pre-approved's pale yellow so the two never blur.
    idle: "border-amber-300 bg-amber-100/80 text-amber-950 hover:border-amber-400 hover:bg-amber-100",
    pressed: "border-amber-600 bg-amber-200/70 text-amber-950 ring-2 ring-amber-500/40",
    count: "text-orange-700",
    icon: "text-orange-600",
    detail: "text-amber-800",
  },
  pending: {
    idle: "border-brand-200 bg-brand-50 text-brand-950 hover:border-brand-300 hover:bg-brand-100/70",
    pressed: "border-brand-600 bg-brand-100 text-brand-950 ring-2 ring-brand-500/30",
    count: "text-brand-700",
    icon: "text-brand-600",
    detail: "text-brand-800",
  },
  preapproved: {
    idle: "border-yellow-200 bg-yellow-50/70 text-yellow-950 hover:border-yellow-300 hover:bg-yellow-50",
    pressed: "border-yellow-600 bg-yellow-100 text-yellow-950 ring-2 ring-yellow-500/40",
    count: "text-yellow-800",
    icon: "text-yellow-700",
    detail: "text-yellow-800",
  },
};

const quiet = {
  idle: "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
  pressed: "border-slate-500 bg-slate-100 text-slate-800 ring-2 ring-slate-400/30",
  count: "text-slate-500",
  icon: "text-slate-400",
  detail: "text-slate-500",
};

/**
 * The top of the dashboard: what needs someone's attention in the current
 * date range, each item a toggle that filters the shipment log below.
 * Payouts sit to the side as context, not as the headline.
 */
export default function ApprovalQueueStrip({
  mode,
  flaggedCount,
  awaitingCount,
  preApprovedCount,
  activeStatus,
  onSelectStatus,
  scopeCount,
  totalPayouts,
  rangeLabel,
  scopeNarrowed,
}: ApprovalQueueStripProps) {
  const toggle = (status: QueueStatus) =>
    onSelectStatus(activeStatus === status ? "all" : status);

  const allClear =
    flaggedCount === 0 &&
    awaitingCount === 0 &&
    (activeStatus === "all" || activeStatus === "approved");

  const scopeText = `${scopeCount} shipment${scopeCount === 1 ? "" : "s"} · ${rangeLabel}${
    scopeNarrowed ? " · filtered" : ""
  }`;

  return (
    <section
      aria-label="Needs attention"
      className="card-surface flex flex-col gap-2 rounded-2xl p-2 lg:flex-row lg:items-stretch"
    >
      {allClear ? (
        <p className="flex min-h-[3.25rem] flex-1 items-center gap-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          <CheckIcon className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>
            <span className="font-semibold">Nothing waiting on you.</span>{" "}
            {scopeCount === 0
              ? "No shipments in this range yet."
              : "Every shipment in this range is approved and none are flagged."}
          </span>
        </p>
      ) : (
        <div
          role="group"
          aria-label="Show only"
          className="grid flex-1 grid-cols-1 gap-1.5 sm:grid-cols-3 sm:gap-2"
        >
          <QueueItem
            status="flagged"
            count={flaggedCount}
            label="flagged"
            detail="needs review"
            icon={<FlagIcon className="h-4 w-4" />}
            pressed={activeStatus === "flagged"}
            onToggle={toggle}
          />
          <QueueItem
            status="pending"
            count={awaitingCount}
            label={mode === "admin" ? "awaiting you" : "awaiting approval"}
            detail="not yet approved"
            icon={<ClockIcon className="h-4 w-4" />}
            pressed={activeStatus === "pending"}
            onToggle={toggle}
          />
          <QueueItem
            status="preapproved"
            count={preApprovedCount}
            label="pre-approved"
            detail={mode === "admin" ? "ready to sign off" : "waiting on admin"}
            icon={<CheckIcon className="h-4 w-4" />}
            pressed={activeStatus === "preapproved"}
            onToggle={toggle}
          />
        </div>
      )}

      <div className="flex flex-col justify-center gap-0.5 px-4 py-2 text-sm lg:min-w-[15rem] lg:border-l lg:border-slate-100 lg:text-right">
        {totalPayouts !== undefined && (
          <p className="text-slate-600">
            <span className="font-semibold tabular-nums text-slate-900">
              {formatCurrency(totalPayouts)}
            </span>{" "}
            crew payouts
          </p>
        )}
        <p className="text-xs text-slate-500">{scopeText}</p>
      </div>
    </section>
  );
}

function QueueItem({
  status,
  count,
  label,
  detail,
  icon,
  pressed,
  onToggle,
}: {
  status: QueueStatus;
  count: number;
  label: string;
  detail: string;
  icon: ReactNode;
  pressed: boolean;
  onToggle: (status: QueueStatus) => void;
}) {
  const tone = count > 0 || pressed ? tones[status] : quiet;

  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onToggle(status)}
      title={pressed ? "Show all statuses" : `Show only ${label} shipments`}
      className={`flex min-h-11 items-center gap-3 rounded-xl border px-4 py-2 text-left sm:min-h-[3.25rem] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 ${
        pressed ? tone.pressed : tone.idle
      }`}
    >
      <span className={`shrink-0 ${tone.icon}`} aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="flex items-baseline gap-1.5">
          <span className={`text-xl font-bold tabular-nums ${tone.count}`}>
            {count}
          </span>
          <span className="truncate text-sm font-semibold">{label}</span>
        </span>
        {/* On phones the label carries the meaning; the detail line returns at sm. */}
        <span className={`hidden truncate text-xs sm:block ${tone.detail}`}>{detail}</span>
      </span>
      {pressed && (
        <span className="shrink-0 opacity-70" aria-hidden="true">
          <XIcon className="h-4 w-4" />
        </span>
      )}
    </button>
  );
}

function FlagIcon({ className }: { className: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v1.5M3 21v-6m0 0 2.77-.693a9 9 0 0 1 6.208.682l.108.054a9 9 0 0 0 6.086.71l3.114-.732a48.524 48.524 0 0 1-.005-10.499l-3.11.732a9 9 0 0 1-6.085-.711l-.108-.054a9 9 0 0 0-6.208-.682L3 4.5M3 15V4.5" />
    </svg>
  );
}

function ClockIcon({ className }: { className: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
    </svg>
  );
}

function CheckIcon({ className }: { className: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
    </svg>
  );
}

function XIcon({ className }: { className: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
    </svg>
  );
}
