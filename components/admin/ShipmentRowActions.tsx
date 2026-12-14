"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { Shipment } from "@/lib/mockData";

interface ShipmentRowActionsProps {
  shipment: Shipment;
  isFlagging: boolean;
  onEdit: () => void;
  onToggleApprove: () => void;
  onToggleFlag: () => void;
  onDelete: () => void;
  /** Secretary: the check pre-approves (yellow) and there's no delete. */
  mode?: "admin" | "secretary";
}

// Approval is a small check, not a headline: grey until hovered (green for
// admin, yellow for secretary), solid once done. Undo lives in the menu.
const checkSlot =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1";

export default function ShipmentRowActions({
  shipment,
  isFlagging,
  onEdit,
  onToggleApprove,
  onToggleFlag,
  onDelete,
  mode = "admin",
}: ShipmentRowActionsProps) {
  const isSecretary = mode === "secretary";
  const preApproved = !shipment.approved && shipment.secretaryApproved === true;

  let approveControl: ReactNode;
  let undoItem: MenuItem | null = null;

  if (shipment.approved) {
    approveControl = (
      <span
        role="img"
        aria-label="Approved"
        title="Approved"
        className={`${checkSlot} border-emerald-200 bg-emerald-50 text-emerald-600`}
      >
        <CheckIcon />
      </span>
    );
    if (!isSecretary) {
      undoItem = { label: "Remove approval", icon: <UndoIcon />, onSelect: onToggleApprove };
    }
  } else if (isSecretary && preApproved) {
    approveControl = (
      <span
        role="img"
        aria-label="Pre-approved"
        title="Pre-approved"
        className={`${checkSlot} border-yellow-300 bg-yellow-100 text-yellow-700`}
      >
        <CheckIcon />
      </span>
    );
    undoItem = { label: "Remove pre-approval", icon: <UndoIcon />, onSelect: onToggleApprove };
  } else {
    const label = isSecretary
      ? "Pre-approve (admin still has to approve)"
      : preApproved
        ? "Approve (pre-approved by secretary)"
        : "Approve";
    const tone = isSecretary
      ? "border-slate-200 bg-white text-slate-400 hover:border-yellow-300 hover:bg-yellow-50 hover:text-yellow-700 focus-visible:ring-yellow-400"
      : preApproved
        ? "border-yellow-300 bg-yellow-50 text-yellow-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600 focus-visible:ring-emerald-400"
        : "border-slate-200 bg-white text-slate-400 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600 focus-visible:ring-emerald-400";
    approveControl = (
      <button
        type="button"
        onClick={onToggleApprove}
        aria-label={label}
        title={label}
        className={`${checkSlot} ${focusRing} ${tone}`}
      >
        <CheckIcon />
      </button>
    );
  }

  const items: MenuItem[] = [
    { label: "Edit", icon: <PencilIcon />, onSelect: onEdit },
    {
      label: shipment.flagged ? "Remove flag" : "Flag",
      hint: shipment.flagged ? undefined : "Write the reason in Remarks",
      icon: <FlagIcon filled={shipment.flagged} />,
      onSelect: onToggleFlag,
      disabled: isFlagging,
    },
  ];
  if (undoItem) items.push(undoItem);
  if (!isSecretary) {
    items.push({
      label: "Delete",
      icon: <TrashIcon />,
      onSelect: onDelete,
      danger: true,
      separated: true,
    });
  }

  return (
    <div className="flex items-center gap-1.5">
      {approveControl}
      <MoreMenu
        items={items}
        busy={isFlagging}
        label={`More actions for ${shipment.shipmentNumber || "shipment"}`}
      />
    </div>
  );
}

interface MenuItem {
  label: string;
  /** Second line under the label, also read as the item's description. */
  hint?: string;
  icon: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
  separated?: boolean;
}

const MENU_WIDTH = 192;
const MENU_GAP = 4;

function MoreMenu({
  items,
  busy,
  label,
}: {
  items: MenuItem[];
  busy: boolean;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPosition(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Place the menu against the trigger in viewport coordinates. It renders in a
  // portal so the table's overflow container can't clip it; flip above the
  // trigger when there isn't room below.
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const height = menu.offsetHeight;
    const fitsBelow = rect.bottom + MENU_GAP + height <= window.innerHeight - 8;
    const top = fitsBelow ? rect.bottom + MENU_GAP : Math.max(8, rect.top - MENU_GAP - height);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - MENU_WIDTH - 8);
    setPosition({ top, left });
  }, [open]);

  // Focus the first item once the menu is placed and visible (a hidden element
  // can't take focus).
  useEffect(() => {
    if (!position) return;
    menuRef.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
      ?.focus();
  }, [position]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    // A fixed menu would drift from its row on scroll or resize; close instead.
    const onViewportChange = (event: Event) => {
      if (event.type === "scroll" && menuRef.current?.contains(event.target as Node)) return;
      close(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [open, close]);

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const menuItems = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []
    );
    const index = menuItems.indexOf(document.activeElement as HTMLButtonElement);
    const focusAt = (i: number) => menuItems[(i + menuItems.length) % menuItems.length]?.focus();

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusAt(index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusAt(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusAt(0);
        break;
      case "End":
        event.preventDefault();
        focusAt(menuItems.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-busy={busy || undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 ${focusRing} focus-visible:ring-brand-400 ${
          open ? "border-slate-300 bg-slate-50 text-slate-700" : ""
        }`}
      >
        {busy ? <Spinner /> : <EllipsisIcon />}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKeyDown}
            style={{
              position: "fixed",
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              width: MENU_WIDTH,
              visibility: position ? "visible" : "hidden",
            }}
            className="z-50 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_8px_24px_rgba(15,23,42,0.12)]"
          >
            {items.map((item) => (
              <div key={item.label}>
                {item.separated && (
                  <div role="separator" className="my-1 h-px bg-slate-100" />
                )}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    close(true);
                    item.onSelect();
                  }}
                  aria-describedby={item.hint ? `${menuId}-${item.label}-hint` : undefined}
                  className={`flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
                    item.hint ? "py-1.5" : ""
                  } ${
                    item.danger
                      ? "text-rose-700 hover:bg-rose-50 focus-visible:bg-rose-50"
                      : "text-slate-700 hover:bg-slate-100 focus-visible:bg-slate-100"
                  }`}
                >
                  <span className={`${item.hint ? "self-start pt-0.5" : ""} ${item.danger ? "text-rose-600" : "text-slate-500"}`}>
                    {item.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block">{item.label}</span>
                    {item.hint && (
                      <span
                        id={`${menuId}-${item.label}-hint`}
                        className="block text-xs font-normal text-slate-500"
                      >
                        {item.hint}
                      </span>
                    )}
                  </span>
                </button>
              </div>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}

function Spinner() {
  return (
    <span className="block h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-slate-500 motion-reduce:animate-none" />
  );
}

function EllipsisIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM12.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM18.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
    </svg>
  );
}

export function FlagIcon({
  filled = false,
  className = "h-4 w-4",
}: {
  filled?: boolean;
  className?: string;
}) {
  return (
    <svg
      className={className}
      fill={filled ? "currentColor" : "none"}
      viewBox="0 0 24 24"
      strokeWidth={1.75}
      stroke="currentColor"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v1.5M3 21v-6m0 0 2.77-.693a9 9 0 0 1 6.208.682l.108.054a9 9 0 0 0 6.086.71l3.114-.732a48.524 48.524 0 0 1-.005-10.499l-3.11.732a9 9 0 0 1-6.085-.711l-.108-.054a9 9 0 0 0-6.208-.682L3 4.5M3 15V4.5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
    </svg>
  );
}
