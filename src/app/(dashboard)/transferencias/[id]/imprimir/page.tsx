"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Printer,
  Send,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ThermalRomaneio } from "@/components/ThermalRomaneio";
import {
  formatTransferNumber,
  getStatusTimestampPatch,
  STATUS_META,
} from "@/lib/transfer-utils";
import type { Transfer, TransferItem, TransferStatus } from "@/types/database";

export default function PrintTransferPage() {
  const params = useParams<{ id: string }>();
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [items, setItems] = useState<TransferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddress, setShowAddress] = useState(true);
  const [showZeroed, setShowZeroed] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadData = useCallback(async () => {
    if (!params?.id) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const [trRes, itemsRes] = await Promise.all([
        supabase
          .from("transfers")
          .select(
            `
            *,
            origin_store:stores!transfers_origin_store_id_fkey(*),
            destination_store:stores!transfers_destination_store_id_fkey(*)
          `
          )
          .eq("id", params.id)
          .maybeSingle(),
        supabase
          .from("transfer_items")
          .select("*")
          .eq("transfer_id", params.id)
          .order("sort_order", { ascending: true })
          .order("product_codigo", { ascending: true }),
      ]);

      if (trRes.data) setTransfer(trRes.data as Transfer);
      if (itemsRes.data) setItems(itemsRes.data as TransferItem[]);
    } finally {
      setLoading(false);
    }
  }, [params?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handlePrint() {
    if (!transfer) return;
    const supabase = createClient();
    const nowIso = new Date().toISOString();
    const nextCount = (transfer.print_count ?? 0) + 1;

    await supabase
      .from("transfers")
      .update({
        print_count: nextCount,
        last_printed_at: nowIso,
      })
      .eq("id", transfer.id);

    setTransfer((prev) =>
      prev ? { ...prev, print_count: nextCount, last_printed_at: nowIso } : prev
    );

    window.print();
  }

  async function handleQuickStatus(nextStatus: TransferStatus) {
    if (!transfer) return;
    setUpdatingStatus(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .update({
          status: nextStatus,
          ...getStatusTimestampPatch(nextStatus),
        })
        .eq("id", transfer.id);

      if (!error) {
        setTransfer((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      }
    } finally {
      setUpdatingStatus(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
        <p className="mt-2 text-sm">Preparando romaneio 80mm...</p>
      </div>
    );
  }

  if (!transfer) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">
          Romaneio não encontrado.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white"
        >
          Voltar
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controles (ocultos na impressão) */}
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href={`/transferencias/${transfer.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para Transferência #{formatTransferNumber(transfer.numero)}
            </Link>
            <h1 className="mt-1 text-lg font-bold text-slate-900">
              Impressão Térmica • Bematech MP-TH (80mm)
            </h1>
            <p className="text-xs text-slate-500">
              Dica: na janela de impressão, escolha a impressora{" "}
              <strong>Bematech</strong>, Margens: <strong>Nenhuma</strong> e
              desmarque <strong>Cabeçalhos e rodapés</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePrint()}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white shadow-sm hover:bg-slate-800 active:scale-[0.98]"
            >
              <Printer className="h-4 w-4" />
              Imprimir Romaneio (80mm)
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showAddress}
                onChange={(e) => setShowAddress(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Incluir endereço/CNPJ da loja destino
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showZeroed}
                onChange={(e) => setShowZeroed(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Listar itens zerados no rodapé
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">
              Status atual:{" "}
              <strong className="text-slate-900">
                {STATUS_META[transfer.status].label}
              </strong>
            </span>
            {transfer.status !== "separado" && transfer.status !== "enviado" && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleQuickStatus("separado")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Marcar Separado
              </button>
            )}
            {transfer.status !== "enviado" && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleQuickStatus("enviado")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Send className="h-3.5 w-3.5" />
                Marcar Enviado
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Pré-visualização / Área de Impressão 80mm */}
      <div className="thermal-print-container flex justify-center py-2">
        <ThermalRomaneio
          transfer={transfer}
          items={items}
          showAddress={showAddress}
          showZeroedItems={showZeroed}
        />
      </div>
    </div>
  );
}
