"use client";

import { AlertTriangle, Check } from "lucide-react";
import { STATUS_META, STATUS_ORDER } from "@/lib/transfer-utils";
import type { TransferStatus } from "@/types/database";

export function StatusBadge({
  status,
  hasStoreChanges = false,
  compact = false,
}: {
  status: TransferStatus;
  hasStoreChanges?: boolean;
  compact?: boolean;
}) {
  const meta = STATUS_META[status] ?? STATUS_META.criado;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${
          compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
        } ${meta.badgeClass}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
        {meta.label}
      </span>

      {hasStoreChanges && (
        <span
          className={`inline-flex items-center gap-1 rounded-full border border-orange-300 bg-orange-50 font-semibold text-orange-800 ${
            compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
          }`}
        >
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Alterado pela loja
        </span>
      )}
    </div>
  );
}

export function StatusStepper({
  currentStatus,
  onSelectStatus,
  disabled = false,
}: {
  currentStatus: TransferStatus;
  onSelectStatus?: (status: TransferStatus) => void;
  disabled?: boolean;
}) {
  const currentIdx = STATUS_ORDER.indexOf(currentStatus);

  return (
    <div className="w-full overflow-x-auto pb-1">
      <ol className="flex min-w-[290px] items-center justify-between gap-1 sm:gap-2">
        {STATUS_ORDER.map((step, index) => {
          const meta = STATUS_META[step];
          const isCompleted = currentIdx > index;
          const isCurrent = currentIdx === index;

          const clickable = Boolean(onSelectStatus) && !disabled && !isCurrent;

          return (
            <li key={step} className="flex flex-1 items-center">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onSelectStatus?.(step)}
                className={`flex w-full flex-col items-center gap-1.5 rounded-xl border px-2 py-2 text-center transition sm:flex-row sm:justify-center sm:px-3 sm:py-2.5 ${
                  isCurrent
                    ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                    : isCompleted
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50"
                } ${!clickable ? "cursor-default" : "cursor-pointer active:scale-[0.98]"}`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    isCurrent
                      ? "bg-white text-slate-900"
                      : isCompleted
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {isCompleted ? <Check className="h-3 w-3" /> : index + 1}
                </span>
                <span className="text-[11px] font-semibold leading-tight sm:text-xs">
                  {meta.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
