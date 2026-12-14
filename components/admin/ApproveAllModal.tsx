"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Shipment } from "@/lib/mockData";
import { useEscapeToClose } from "@/components/ui/useEscapeToClose";

interface ApproveAllModalProps {
  open: boolean;
  /** Unapproved shipments in the current view. */
  pending: Shipment[];
  /** Plain-language filter scope, e.g. "all time" or "This week · Client: Charoen". */
  scopeLabel: string;
  onClose: () => void;
  onConfirm: (ids: string[], kind: "pre-approved" | "all") => void;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export default function ApproveAllModal({
  open,
  pending,
  scopeLabel,
  onClose,
  onConfirm,
}: ApproveAllModalProps) {
  const [includeFlagged, setIncludeFlagged] = useState(false);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEscapeToClose(open, onClose);

  const flaggedCount = useMemo(
    () => pending.filter((s) => s.flagged).length,
    [pending]
  );
  const eligible = useMemo(
    () => (includeFlagged ? pending : pending.filter((s) => !s.flagged)),
    [pending, includeFlagged]
  );
  const preApproved = useMemo(
    () => eligible.filter((s) => s.secretaryApproved),
    [eligible]
  );

  // Reset to the safe default each time, and hand focus back on close.
  useEffect(() => {
    if (!open) return;
    setIncludeFlagged(false);
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => {
      (primaryRef.current && !primaryRef.current.disabled
        ? primaryRef.current
        : cancelRef.current
      )?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
      returnFocusRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const flaggedPart =
    flaggedCount === 0
      ? null
      : includeFlagged
        ? `${flaggedCount} flagged included`
        : `${flaggedCount} flagged excluded`;
  const scopeLine = [
    `Approve ${plural(eligible.length, "shipment", "shipments")}`,
    scopeLabel,
    flaggedPart,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        className="absolute inset-0 bg-slate-900/50"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="approve-all-title"
        aria-describedby="approve-all-scope"
        className="relative w-full max-w-lg overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h2 id="approve-all-title" className="text-lg font-semibold text-slate-900">
          Approve shipments in this view?
        </h2>
        <p
          id="approve-all-scope"
          className="mt-2 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900 tabular-nums"
        >
          {scopeLine}
        </p>
        <p className="mt-3 text-sm text-slate-600">
          Approved shipments count toward driver and helper payouts. You can
          undo right after approving.
        </p>

        <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
          <Count label="In scope" value={eligible.length} />
          <Count label="Pre-approved" value={preApproved.length} />
          <Count
            label="Not reviewed"
            value={eligible.length - preApproved.length}
          />
        </dl>

        {flaggedCount > 0 && (
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
            <input
              type="checkbox"
              checked={includeFlagged}
              onChange={(e) => setIncludeFlagged(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus-visible:ring-2 focus-visible:ring-amber-500/50"
            />
            <span>
              Also approve {plural(flaggedCount, "flagged shipment", "flagged shipments")}
              <span className="block text-xs text-amber-800">
                Flagged rows need a look first, so they’re left out unless you
                tick this.
              </span>
            </span>
          </label>
        )}

        {preApproved.length === 0 && (
          <p className="mt-4 text-sm text-slate-600">
            No pre-approved shipments in this view yet.
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={eligible.length === 0}
            onClick={() => onConfirm(eligible.map((s) => s.id), "all")}
            className="rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
          >
            Approve all {eligible.length}
          </button>
          <button
            ref={primaryRef}
            type="button"
            disabled={preApproved.length === 0}
            onClick={() => onConfirm(preApproved.map((s) => s.id), "pre-approved")}
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Approve pre-approved only ({preApproved.length})
          </button>
        </div>
      </div>
    </div>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-base font-semibold text-slate-900 tabular-nums">{value}</dd>
    </div>
  );
}
