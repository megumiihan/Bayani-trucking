"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ActionStatusMessage = {
  tone: "success" | "error";
  text: string;
  /** Undo after a success, Retry after an error. */
  action?: { label: string; onClick: () => void };
};

type ShownMessage = ActionStatusMessage & { key: number };

/** Successes with an undo stay long enough to reach the button. */
const SUCCESS_MS = 5000;
const UNDO_MS = 10000;

export function useActionStatus() {
  const [message, setMessage] = useState<ShownMessage | null>(null);
  const counter = useRef(0);

  const show = useCallback((next: ActionStatusMessage) => {
    counter.current += 1;
    setMessage({ ...next, key: counter.current });
  }, []);

  const dismiss = useCallback(() => setMessage(null), []);

  return { message, show, dismiss };
}

/**
 * Both live regions stay mounted so screen readers pick up every change:
 * successes are polite, errors interrupt. Errors stay until dismissed or
 * retried; successes clear themselves, paused while hovered or focused.
 */
export default function ActionStatus({
  message,
  onDismiss,
}: {
  message: ShownMessage | null;
  onDismiss: () => void;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!message || message.tone === "error" || paused) return;
    const timer = window.setTimeout(
      onDismiss,
      message.action ? UNDO_MS : SUCCESS_MS
    );
    return () => window.clearTimeout(timer);
  }, [message, paused, onDismiss]);

  useEffect(() => {
    setPaused(false);
  }, [message?.key]);

  const success = message?.tone === "success" ? message : null;
  const error = message?.tone === "error" ? message : null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <div role="status" aria-live="polite" aria-atomic="true">
        {success && (
          <StatusBar key={success.key} message={success} onDismiss={onDismiss} />
        )}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true">
        {error && (
          <StatusBar key={error.key} message={error} onDismiss={onDismiss} />
        )}
      </div>
    </div>
  );
}

function StatusBar({
  message,
  onDismiss,
}: {
  message: ShownMessage;
  onDismiss: () => void;
}) {
  const isError = message.tone === "error";

  return (
    <div
      className={`pointer-events-auto flex w-full max-w-xl items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-[0_8px_24px_-6px_rgba(15,23,42,0.25)] motion-safe:animate-[status-in_220ms_cubic-bezier(0.16,1,0.3,1)] ${
        isError
          ? "border-red-200 bg-red-50 text-red-900"
          : "border-slate-800 bg-slate-900 text-white"
      }`}
    >
      {isError ? (
        <svg className="mt-0.5 h-4 w-4 shrink-0 text-red-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
        </svg>
      ) : (
        <svg className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
        </svg>
      )}
      <p className="min-w-0 flex-1 break-words">{message.text}</p>
      {message.action && (
        <button
          type="button"
          onClick={() => {
            const run = message.action!.onClick;
            onDismiss();
            run();
          }}
          className={`shrink-0 rounded-md px-2 py-0.5 font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 ${
            isError
              ? "text-red-800 hover:bg-red-100 focus-visible:ring-red-500/50"
              : "text-emerald-300 hover:bg-white/10 focus-visible:ring-emerald-400/60"
          }`}
        >
          {message.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className={`-mr-1 shrink-0 rounded-md p-0.5 focus-visible:outline-none focus-visible:ring-2 ${
          isError
            ? "text-red-700 hover:bg-red-100 focus-visible:ring-red-500/50"
            : "text-slate-400 hover:bg-white/10 hover:text-white focus-visible:ring-emerald-400/60"
        }`}
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}
