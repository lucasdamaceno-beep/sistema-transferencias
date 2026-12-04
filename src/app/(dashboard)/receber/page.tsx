"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
  PackageCheck,
  RefreshCw,
  Truck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { ConfirmReceiptModal } from "@/components/CollectionAndReceiptModals";
import {
  formatDateBR,
  formatDateTimeBR,
  formatTransferNumber,
  getStatusTimestampPatch,
  summarizeTransferItems,
} from "@/lib/transfer-utils";
import type { Transfer } from "@/types/database";

export default function ReceberPage() {
  const { profile, isMaster } = useAuth();
  const [incoming, setIncoming] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [receiptTarget, setReceiptTarget] = useState<Transfer | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchIncoming = useCallback(
    async (silent = false) => {
      if (!profile?.store_id && !isMaster) {
        setLoading(false);
        return;
      }

      if (!silent) setLoading(true);
      else setRefreshing(true);

      try {
        const supabase = createClient();
        let query = supabase
          .from("transfers")
          .select(
            `
            *,
            origin_store:stores!transfers_origin_store_id_fkey(*),
            destination_store:stores!transfers_destination_store_id_fkey(*),
            items:transfer_items(*)
          `
          )
          .in("status", ["enviado", "recebido"])
          .order("sent_at", { ascending: false })
          .limit(100);

        if (!isMaster && profile?.store_id) {
          query = query.eq("destination_store_id", profile.store_id);
        }

        const { data } = await query;
        if (data) setIncoming(data as Transfer[]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile?.store_id, isMaster]
  );

  useEffect(() => {
    void fetchIncoming();

    const supabase = createClient();
    const channel = supabase
      .channel("store-receber-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transfers" },
        () => {
          void fetchIncoming(true);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchIncoming]);

  async function handleConfirmReceipt(receiverName: string, notes: string) {
    if (!receiptTarget) return;
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .update({
          status: "recebido",
          received_by_name: receiverName,
          received_notes: notes,
          ...getStatusTimestampPatch("recebido"),
        })
        .eq("id", receiptTarget.id);

      if (!error) {
        await supabase.from("transfer_item_logs").insert({
          transfer_id: receiptTarget.id,
          transfer_item_id: null,
          product_codigo: "RECEBIMENTO",
          product_descricao: `Recebido por ${receiverName}`,
          qtd_anterior: 0,
          qtd_nova: 0,
          acao: "status_alterado",
          observacao: `Enviado → Recebido (Recebido por: ${receiverName}${
            notes ? ` • Obs: ${notes}` : ""
          })`,
          changed_by: profile?.id ?? null,
          changed_by_email: profile?.email ?? "",
        });
        setReceiptTarget(null);
        await fetchIncoming(true);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const pendingToReceive = useMemo(
    () => incoming.filter((t) => t.status === "enviado"),
    [incoming]
  );
  const alreadyReceived = useMemo(
    () => incoming.filter((t) => t.status === "recebido"),
    [incoming]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            <PackageCheck className="h-6 w-6 text-emerald-600" />
            Receber • {profile?.store?.sigla ?? "Minha Loja"}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Veja as mercadorias que foram enviadas para sua loja e confirme
            assim que chegarem.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchIncoming(true)}
          disabled={refreshing}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Atualizar
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
          <p className="mt-2 text-sm">Verificando entregas chegando...</p>
        </div>
      ) : (
        <>
          {/* Seção 1: Chegando agora (Enviado) */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Chegando na sua loja ({pendingToReceive.length})
              </h2>
            </div>

            {pendingToReceive.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Nenhuma transferência pendente de recebimento no momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {pendingToReceive.map((t) => {
                  const summary = summarizeTransferItems(t.items ?? []);
                  return (
                    <div
                      key={t.id}
                      className="rounded-2xl border-2 border-indigo-200 bg-white p-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-slate-800">
                            #{formatTransferNumber(t.numero)}
                          </span>
                          <div className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                            <span>De: {t.origin_store?.sigla}</span>
                            <ArrowRight className="h-4 w-4 text-slate-400" />
                            <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-sm text-white">
                              {t.destination_store?.sigla}
                            </span>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDateBR(t.order_date)}
                        </span>
                      </div>

                      <div className="mt-3 rounded-xl bg-indigo-50/70 p-3 text-xs text-indigo-950">
                        <p>
                          <strong>Retirado por:</strong>{" "}
                          {t.collected_by_name || "Não informado"}
                        </p>
                        <p className="mt-0.5 text-indigo-800">
                          Enviado em {formatDateTimeBR(t.sent_at)} •{" "}
                          <strong>{summary.totalSkusAtivos} produtos</strong> (
                          <strong>{summary.totalUnidadesEnviadas} un.</strong>)
                        </p>
                      </div>

                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <Link
                          href={`/transferencias/${t.id}`}
                          className="flex h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-50"
                        >
                          Ver lista de produtos
                        </Link>
                        <button
                          type="button"
                          onClick={() => setReceiptTarget(t)}
                          className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98]"
                        >
                          <PackageCheck className="h-4 w-4" />
                          Confirmar Recebimento
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Seção 2: Já Recebidos */}
          {alreadyReceived.length > 0 && (
            <section className="space-y-3 pt-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-700">
                  Já recebidos ({alreadyReceived.length})
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {alreadyReceived.map((t) => {
                  const summary = summarizeTransferItems(t.items ?? []);
                  return (
                    <Link
                      key={t.id}
                      href={`/transferencias/${t.id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                          <span className="font-mono text-xs text-slate-500">
                            #{formatTransferNumber(t.numero)}
                          </span>
                          <span>De {t.origin_store?.sigla}</span>
                          <span className="text-xs font-normal text-slate-500">
                            • {summary.totalSkusAtivos} produtos (
                            {summary.totalUnidadesEnviadas} un.)
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-emerald-800">
                          Recebido por{" "}
                          <strong>{t.received_by_name || "—"}</strong> em{" "}
                          {formatDateTimeBR(t.received_at)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                        Recebido
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {receiptTarget && (
        <ConfirmReceiptModal
          transferNumber={formatTransferNumber(receiptTarget.numero)}
          originSigla={receiptTarget.origin_store?.sigla ?? "—"}
          destinationSigla={receiptTarget.destination_store?.sigla ?? "—"}
          defaultReceiverName={profile?.nome ?? ""}
          submitting={submitting}
          onConfirm={(name, notes) => void handleConfirmReceipt(name, notes)}
          onClose={() => setReceiptTarget(null)}
        />
      )}
    </div>
  );
}
