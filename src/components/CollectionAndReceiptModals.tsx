"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, PackageCheck, Truck, X } from "lucide-react";

interface CollectModalProps {
  transferNumber: string;
  originSigla: string;
  destinationSigla: string;
  submitting: boolean;
  onConfirm: (collectorName: string) => void;
  onClose: () => void;
}

export function CollectTransferModal({
  transferNumber,
  originSigla,
  destinationSigla,
  submitting,
  onConfirm,
  onClose,
}: CollectModalProps) {
  const [collectorName, setCollectorName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = collectorName.trim();
    if (!cleaned) return;
    onConfirm(cleaned);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Sinalizar Coletado
              </h2>
              <p className="text-xs text-slate-500">
                Romaneio #{transferNumber} • {originSigla} → {destinationSigla}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="collector-name"
              className="mb-1.5 block text-sm font-semibold text-slate-800"
            >
              Nome de quem retirou a caixa *
            </label>
            <input
              ref={inputRef}
              id="collector-name"
              type="text"
              required
              value={collectorName}
              onChange={(e) => setCollectorName(e.target.value)}
              placeholder="Ex: João (Motoboy) ou Maria (Malote)"
              className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base font-medium text-slate-900 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Esse nome ficará visível para o Master e para a loja{" "}
              <strong>{destinationSigla}</strong>.
            </p>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-12 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !collectorName.trim()}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Truck className="h-4 w-4" />
              )}
              Confirmar Coleta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ReceiptModalProps {
  transferNumber: string;
  originSigla: string;
  destinationSigla: string;
  defaultReceiverName?: string;
  submitting: boolean;
  onConfirm: (receiverName: string, notes: string) => void;
  onClose: () => void;
}

export function ConfirmReceiptModal({
  transferNumber,
  originSigla,
  destinationSigla,
  defaultReceiverName = "",
  submitting,
  onConfirm,
  onClose,
}: ReceiptModalProps) {
  const [receiverName, setReceiverName] = useState(defaultReceiverName);
  const [notes, setNotes] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = receiverName.trim();
    if (!cleaned) return;
    onConfirm(cleaned, notes.trim());
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <PackageCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Confirmar Recebimento
              </h2>
              <p className="text-xs text-slate-500">
                Romaneio #{transferNumber} • De {originSigla} para{" "}
                {destinationSigla}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="receiver-name"
              className="mb-1.5 block text-sm font-semibold text-slate-800"
            >
              Seu nome (quem recebeu e conferiu) *
            </label>
            <input
              ref={inputRef}
              id="receiver-name"
              type="text"
              required
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              placeholder="Ex: Ana Paula (Gerente)"
              className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base font-medium text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          <div>
            <label
              htmlFor="receiver-notes"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Observação do recebimento (opcional)
            </label>
            <input
              id="receiver-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Tudo certo / 1 caixa chegou amassada..."
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-12 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !receiverName.trim()}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PackageCheck className="h-4 w-4" />
              )}
              Marcar como Recebido
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
