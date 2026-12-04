"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Loader2,
  PackageCheck,
  RefreshCw,
  Truck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import {
  calculateMasterProgress,
  formatDateBR,
  formatDateTimeBR,
  formatTransferNumber,
  getTodayIsoLocal,
} from "@/lib/transfer-utils";
import type { Transfer } from "@/types/database";

type PeriodFilter = "hoje" | "7dias" | "todos";

export default function PainelMasterPage() {
  const { isMaster } = useAuth();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<PeriodFilter>("7dias");

  const loadTransfers = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("transfers")
        .select(
          `
          *,
          origin_store:stores!transfers_origin_store_id_fkey(*),
          destination_store:stores!transfers_destination_store_id_fkey(*),
          items:transfer_items(*)
        `
        )
        .neq("status", "rascunho")
        .order("updated_at", { ascending: false })
        .limit(300);

      if (data) setTransfers(data as Transfer[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTransfers();

    const supabase = createClient();
    const channel = supabase
      .channel("master-painel-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transfers" },
        () => {
          void loadTransfers();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadTransfers]);

  const scopedTransfers = useMemo(() => {
    if (period === "todos") return transfers;
    const today = getTodayIsoLocal();
    if (period === "hoje") {
      return transfers.filter((t) => t.order_date === today);
    }
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    return transfers.filter((t) => t.order_date >= cutoffIso);
  }, [transfers, period]);

  const metrics = useMemo(
    () => calculateMasterProgress(scopedTransfers),
    [scopedTransfers]
  );

  const recentCollected = useMemo(
    () =>
      scopedTransfers
        .filter((t) => t.status === "enviado" || t.status === "recebido")
        .slice(0, 12),
    [scopedTransfers]
  );

  const alteredByStore = useMemo(
    () => scopedTransfers.filter((t) => t.has_store_changes).slice(0, 12),
    [scopedTransfers]
  );

  if (!isMaster) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        O Painel de Progresso é exclusivo para o usuário <strong>Master</strong>.{" "}
        <Link href="/" className="font-semibold underline">
          Voltar para Home
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            <BarChart3 className="h-6 w-6 text-slate-800" />
            Painel de Progresso
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Resumo em tempo real do andamento das separações, coletas e
            recebimentos nas lojas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
            {(
              [
                { id: "hoje", label: "Hoje" },
                { id: "7dias", label: "7 dias" },
                { id: "todos", label: "Todos" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  period === opt.id
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadTransfers()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
        </div>
      ) : (
        <>
          {/* Progresso Geral */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Andamento Geral ({metrics.total} transferências)
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {metrics.percentualConcluido}% recebidas no destino
                </p>
                <p className="text-xs text-slate-500">
                  {metrics.percentualExpedido}% já coletadas/enviadas •{" "}
                  {metrics.totalUnidadesConfirmadas} unidades confirmadas no
                  período
                </p>
              </div>
              <Link
                href="/"
                className="text-xs font-bold text-slate-700 underline hover:text-slate-900"
              >
                Ver lista completa na Home →
              </Link>
            </div>

            {/* Barra empilhada por etapa */}
            {metrics.total > 0 && (
              <div className="mt-4 flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
                {metrics.recebido > 0 && (
                  <div
                    style={{
                      width: `${(metrics.recebido / metrics.total) * 100}%`,
                    }}
                    title={`Recebido: ${metrics.recebido}`}
                    className="bg-emerald-500 transition-all"
                  />
                )}
                {metrics.enviado > 0 && (
                  <div
                    style={{
                      width: `${(metrics.enviado / metrics.total) * 100}%`,
                    }}
                    title={`Enviado: ${metrics.enviado}`}
                    className="bg-indigo-500 transition-all"
                  />
                )}
                {metrics.aguardandoColeta > 0 && (
                  <div
                    style={{
                      width: `${
                        (metrics.aguardandoColeta / metrics.total) * 100
                      }%`,
                    }}
                    title={`Aguardando coleta: ${metrics.aguardandoColeta}`}
                    className="bg-blue-500 transition-all"
                  />
                )}
                {metrics.emSeparacao > 0 && (
                  <div
                    style={{
                      width: `${(metrics.emSeparacao / metrics.total) * 100}%`,
                    }}
                    title={`Em separação: ${metrics.emSeparacao}`}
                    className="bg-amber-400 transition-all"
                  />
                )}
                {metrics.aguardandoSeparacao > 0 && (
                  <div
                    style={{
                      width: `${
                        (metrics.aguardandoSeparacao / metrics.total) * 100
                      }%`,
                    }}
                    title={`Aguardando separação: ${metrics.aguardandoSeparacao}`}
                    className="bg-rose-400 transition-all"
                  />
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl bg-rose-50 p-3">
                <p className="text-[11px] font-semibold text-rose-800">
                  Aguard. separação
                </p>
                <p className="mt-1 text-2xl font-extrabold text-rose-950">
                  {metrics.aguardandoSeparacao}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="text-[11px] font-semibold text-amber-800">
                  Em separação
                </p>
                <p className="mt-1 text-2xl font-extrabold text-amber-950">
                  {metrics.emSeparacao}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3">
                <p className="text-[11px] font-semibold text-blue-800">
                  Aguard. coleta
                </p>
                <p className="mt-1 text-2xl font-extrabold text-blue-950">
                  {metrics.aguardandoColeta}
                </p>
              </div>
              <div className="rounded-xl bg-indigo-50 p-3">
                <p className="text-[11px] font-semibold text-indigo-800">
                  Enviado (trânsito)
                </p>
                <p className="mt-1 text-2xl font-extrabold text-indigo-950">
                  {metrics.enviado}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="text-[11px] font-semibold text-emerald-800">
                  Recebido
                </p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-950">
                  {metrics.recebido}
                </p>
              </div>
              <div className="rounded-xl bg-orange-50 p-3">
                <p className="text-[11px] font-semibold text-orange-800">
                  Alteradas pela loja
                </p>
                <p className="mt-1 text-2xl font-extrabold text-orange-950">
                  {metrics.alteradasPelaLoja}
                </p>
              </div>
            </div>
          </div>

          {/* Progresso por Loja Origem */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Progresso por Loja Origem
            </h2>
            {metrics.porLojaOrigem.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                Nenhuma transferência neste período.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {metrics.porLojaOrigem.map((row) => {
                  const donePct = Math.round(
                    ((row.enviado + row.recebido) / row.total) * 100
                  );
                  return (
                    <div
                      key={row.storeId}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 font-extrabold text-white">
                            {row.sigla}
                          </span>
                          <span className="font-bold text-slate-700">
                            {row.total} romaneio{row.total > 1 ? "s" : ""}
                          </span>
                          {row.alteradas > 0 && (
                            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-800">
                              {row.alteradas} alterada
                              {row.alteradas > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        <span className="font-bold text-slate-600">
                          {donePct}% expedido
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600">
                        <span>
                          Aguard. separação:{" "}
                          <strong className="text-rose-700">
                            {row.aguardandoSeparacao}
                          </strong>
                        </span>
                        <span>
                          Em separação: <strong>{row.emSeparacao}</strong>
                        </span>
                        <span>
                          Aguard. coleta: <strong>{row.aguardandoColeta}</strong>
                        </span>
                        <span>
                          Enviado: <strong>{row.enviado}</strong>
                        </span>
                        <span>
                          Recebido: <strong>{row.recebido}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Retirados (Quem coletou) + Alterações das Lojas */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Coletas e Entregas Recentes
                </h2>
              </div>

              {recentCollected.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">
                  Nenhuma transferência coletada neste período.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {recentCollected.map((t) => (
                    <li key={t.id}>
                      <Link
                        href={`/transferencias/${t.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs transition hover:border-slate-300"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <span className="font-mono text-slate-500">
                              #{formatTransferNumber(t.numero)}
                            </span>
                            <span>{t.origin_store?.sigla}</span>
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <span>{t.destination_store?.sigla}</span>
                          </div>
                          <p className="mt-0.5 text-slate-700">
                            <strong>Retirado por:</strong>{" "}
                            {t.collected_by_name || "Não informado"}
                          </p>
                          {t.status === "recebido" && (
                            <p className="mt-0.5 text-emerald-700">
                              <strong>Recebido por:</strong>{" "}
                              {t.received_by_name || "—"} (
                              {formatDateTimeBR(t.received_at)})
                            </p>
                          )}
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            t.status === "recebido"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-indigo-100 text-indigo-800"
                          }`}
                        >
                          {t.status === "recebido" ? (
                            <>
                              <PackageCheck className="h-3 w-3" />
                              Recebido
                            </>
                          ) : (
                            <>
                              <Truck className="h-3 w-3" />
                              Enviado
                            </>
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-orange-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Alterações Feitas pelas Lojas ({alteredByStore.length})
                </h2>
              </div>

              {alteredByStore.length === 0 ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Nenhuma divergência registrada pelas lojas neste período.
                </div>
              ) : (
                <ul className="mt-3 space-y-2">
                  {alteredByStore.map((t) => (
                    <li key={t.id}>
                      <Link
                        href={`/transferencias/${t.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50/50 p-3 text-xs transition hover:bg-orange-50"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <span className="font-mono text-slate-500">
                              #{formatTransferNumber(t.numero)}
                            </span>
                            <span>{t.origin_store?.sigla}</span>
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <span>{t.destination_store?.sigla}</span>
                          </div>
                          <p className="mt-0.5 text-slate-600">
                            Data: {formatDateBR(t.order_date)}
                          </p>
                        </div>
                        <span className="font-bold text-orange-800">
                          Conferir →
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
