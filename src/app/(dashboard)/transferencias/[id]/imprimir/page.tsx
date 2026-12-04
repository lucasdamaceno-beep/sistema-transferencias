"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  Printer,
  Receipt,
  Save,
  Truck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { ThermalRomaneio } from "@/components/ThermalRomaneio";
import { CollectTransferModal } from "@/components/CollectionAndReceiptModals";
import {
  canMarkCollected,
  canPrintRomaneio,
  formatTransferNumber,
  getStatusTimestampPatch,
  STATUS_META,
} from "@/lib/transfer-utils";
import type { Transfer, TransferItem } from "@/types/database";

export default function PrintTransferPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { profile, isMaster } = useAuth();

  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [items, setItems] = useState<TransferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddress, setShowAddress] = useState(true);
  const [showZeroed, setShowZeroed] = useState(false);
  const [showCollectModal, setShowCollectModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [invoiceSavedToast, setInvoiceSavedToast] = useState(false);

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

      if (trRes.data) {
        const t = trRes.data as Transfer;
        setTransfer(t);
        setInvoiceNumber(t.pedido_erp ?? "");
      }
      if (itemsRes.data) setItems(itemsRes.data as TransferItem[]);
    } finally {
      setLoading(false);
    }
  }, [params?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!transfer) return;
    setSavingInvoice(true);
    setInvoiceSavedToast(false);
    try {
      const supabase = createClient();
      const cleaned = invoiceNumber.trim();
      const { error } = await supabase
        .from("transfers")
        .update({ pedido_erp: cleaned })
        .eq("id", transfer.id);
      if (!error) {
        setTransfer((prev) => (prev ? { ...prev, pedido_erp: cleaned } : prev));
        setInvoiceSavedToast(true);
        setTimeout(() => setInvoiceSavedToast(false), 2500);
      }
    } finally {
      setSavingInvoice(false);
    }
  }

  async function handlePrint() {
    if (!transfer || !canPrintRomaneio(transfer.status)) return;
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

  async function handleConfirmCollection(collectorName: string) {
    if (!transfer) return;
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .update({
          status: "enviado",
          collected_by_name: collectorName,
          ...getStatusTimestampPatch("enviado"),
        })
        .eq("id", transfer.id);

      if (!error) {
        await supabase.from("transfer_item_logs").insert({
          transfer_id: transfer.id,
          transfer_item_id: null,
          product_codigo: "COLETA",
          product_descricao: `Retirado por ${collectorName}`,
          qtd_anterior: 0,
          qtd_nova: 0,
          acao: "status_alterado",
          observacao: `Aguardando coleta → Enviado (Retirado por: ${collectorName})`,
          changed_by: profile?.id ?? null,
          changed_by_email: profile?.email ?? "",
        });
        setShowCollectModal(false);
        router.push(`/transferencias/${transfer.id}`);
      }
    } finally {
      setSubmitting(false);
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
          Voltar para Home
        </Link>
      </div>
    );
  }

  // Trava: só permite imprimir na etapa "Aguardando coleta"
  if (!canPrintRomaneio(transfer.status)) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Impressão disponível apenas em &ldquo;Aguardando coleta&rdquo;
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Esta transferência está atualmente em{" "}
          <strong>{STATUS_META[transfer.status]?.label}</strong>.
          {transfer.status === "em_separacao"
            ? " Finalize a separação primeiro para liberar o romaneio."
            : " A impressão fica disponível somente antes da coleta."}
        </p>
        <Link
          href={`/transferencias/${transfer.id}`}
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para a Transferência
        </Link>
      </div>
    );
  }

  const isOriginStore = Boolean(
    !isMaster && profile?.store_id === transfer.origin_store_id
  );
  const allowCollect = canMarkCollected(
    transfer.status,
    isOriginStore,
    isMaster
  );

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
              Na janela de impressão, escolha a <strong>Bematech</strong>,
              Margens: <strong>Nenhuma</strong> e desmarque{" "}
              <strong>Cabeçalhos e rodapés</strong>.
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

            {allowCollect && (
              <button
                type="button"
                onClick={() => setShowCollectModal(true)}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
              >
                <Truck className="h-4 w-4" />
                Sinalizar Coletado
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <form
            onSubmit={(e) => void handleSaveInvoice(e)}
            className="flex flex-1 flex-wrap items-center gap-2"
          >
            <label
              htmlFor="print-nota"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700"
            >
              <Receipt className="h-4 w-4 text-slate-500" />
              Número da Nota:
            </label>
            <input
              id="print-nota"
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="Digite o nº da nota..."
              className="h-9 w-44 rounded-lg border border-slate-300 px-2.5 text-xs font-bold text-slate-900"
            />
            <button
              type="submit"
              disabled={savingInvoice}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-900 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-slate-900 hover:text-white disabled:opacity-50"
            >
              {savingInvoice ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Salvar Nota
            </button>
            {invoiceSavedToast && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Salvo!
              </span>
            )}
          </form>

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showAddress}
                onChange={(e) => setShowAddress(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Endereço/CNPJ destino
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showZeroed}
                onChange={(e) => setShowZeroed(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Itens zerados
            </label>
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

      {showCollectModal && (
        <CollectTransferModal
          transferNumber={formatTransferNumber(transfer.numero)}
          originSigla={transfer.origin_store?.sigla ?? "—"}
          destinationSigla={transfer.destination_store?.sigla ?? "—"}
          submitting={submitting}
          onConfirm={(name) => void handleConfirmCollection(name)}
          onClose={() => setShowCollectModal(false)}
        />
      )}
    </div>
  );
}
