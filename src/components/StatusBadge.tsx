"use client";

import { AlertTriangle, Check, UserCheck } from "lucide-react";
import { STATUS_META, STATUS_ORDER } from "@/lib/transfer-utils";
import type { TransferStatus } from "@/types/database";

export function StatusBadge({
  status,
  hasStoreChanges = false,
  collectedByName,
  receivedByName,
  compact = false,
}: {
  status: TransferStatus;
  hasStoreChanges?: boolean;
  collectedByName?: string | null;
  receivedByName?: string | null;
  compact?: boolean;
}) {
  const meta = STATUS_META[status] ?? STATUS_META.em_separacao;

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

      {status === "enviado" && collectedByName && (
        <span
          className={`inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50/70 font-semibold text-indigo-800 ${
            compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
          }`}
        >
          <UserCheck className="h-3 w-3 shrink-0" />
          Retirado por: {collectedByName}
        </span>
      )}

      {status === "recebido" && receivedByName && (
        <span
          className={`inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/70 font-semibold text-emerald-800 ${
            compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
          }`}
        >
          <Check className="h-3 w-3 shrink-0" />
          Recebido por: {receivedByName}
        </span>
      )}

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
}: {
  currentStatus: TransferStatus;
}) {
  const currentIdx = STATUS_ORDER.indexOf(currentStatus);

  return (
    <div className="w-full overflow-x-auto pb-0.5">
      <ol className="flex min-w-[290px] items-center justify-between gap-1.5 sm:gap-2">
        {STATUS_ORDER.map((step, index) => {
          const meta = STATUS_META[step];
          const isCompleted = currentIdx > index;
          const isCurrent = currentIdx === index;

          return (
            <li key={step} className="flex flex-1 items-center">
              <div
                className={`flex w-full flex-col items-center gap-1 rounded-xl border px-2 py-2 text-center sm:flex-row sm:justify-center sm:gap-2 sm:px-3 ${
                  isCurrent
                    ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                    : isCompleted
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-slate-50/70 text-slate-400"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    isCurrent
                      ? "bg-white text-slate-900"
                      : isCompleted
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {isCompleted ? <Check className="h-3 w-3" /> : index + 1}
                </span>
                <span className="text-[11px] font-semibold leading-tight sm:text-xs">
                  {meta.shortLabel}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
