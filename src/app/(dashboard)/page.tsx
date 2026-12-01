"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Filter,
  Loader2,
  Package,
  PlusCircle,
  Printer,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatDateBR,
  formatTransferNumber,
  STATUS_META,
  STATUS_ORDER,
  summarizeTransferItems,
} from "@/lib/transfer-utils";
import type { Transfer, TransferStatus } from "@/types/database";

export default function DashboardPage() {
  const { profile, stores, isMaster } = useAuth();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [originFilter, setOriginFilter] = useState("");
  const [destFilter, setDestFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | TransferStatus>("");
  const [dateFilter, setDateFilter] = useState("");
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  const fetchTransfers = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("transfers")
        .select(
          `
          *,
          origin_store:stores!transfers_origin_store_id_fkey(*),
          destination_store:stores!transfers_destination_store_id_fkey(*),
          items:transfer_items(*)
        `
        )
        .order("order_date", { ascending: false })
        .order("numero", { ascending: false })
        .limit(200);

      if (!error && data) {
        setTransfers(data as Transfer[]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchTransfers();

    const supabase = createClient();
    const channel = supabase
      .channel("dashboard-transfers-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transfers" },
        () => {
          void fetchTransfers(true);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transfer_items" },
        () => {
          void fetchTransfers(true);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchTransfers]);

  const filteredTransfers = useMemo(() => {
    return transfers.filter((t) => {
      if (originFilter && t.origin_store_id !== originFilter) return false;
      if (destFilter && t.destination_store_id !== destFilter) return false;
      if (statusFilter && t.status !== statusFilter) return false;
      if (dateFilter && t.order_date !== dateFilter) return false;
      if (onlyChanges && !t.has_store_changes) return false;
      return true;
    });
  }, [transfers, originFilter, destFilter, statusFilter, dateFilter, onlyChanges]);

  const counts = useMemo(() => {
    const base = {
      criado: 0,
      separando: 0,
      separado: 0,
      enviado: 0,
      alteradas: 0,
    };
    for (const t of transfers) {
      if (t.status === "criado") base.criado += 1;
      if (t.status === "separando") base.separando += 1;
      if (t.status === "separado") base.separado += 1;
      if (t.status === "enviado") base.enviado += 1;
      if (t.has_store_changes) base.alteradas += 1;
    }
    return base;
  }, [transfers]);

  const batchPrintQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (dateFilter) params.set("date", dateFilter);
    if (originFilter) params.set("origin", originFilter);
    else if (!isMaster && profile?.store_id) params.set("origin", profile.store_id);
    if (statusFilter) params.set("status", statusFilter);
    return params.toString();
  }, [dateFilter, originFilter, isMaster, profile?.store_id, statusFilter]);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {isMaster
              ? "Painel de Transferências"
              : `Transferências • ${profile?.store?.sigla ?? "Minha Loja"}`}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            {isMaster
              ? "Acompanhe em tempo real o status e qualquer alteração feita pelas lojas."
              : "Confira os pedidos recebidos, ajuste quantidades se necessário e imprima o romaneio 80mm."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchTransfers(true)}
            disabled={refreshing}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] sm:text-sm"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Atualizar</span>
          </button>

          {filteredTransfers.length > 0 && (
            <Link
              href={`/imprimir-lote${batchPrintQuery ? `?${batchPrintQuery}` : ""}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] sm:text-sm"
            >
              <Printer className="h-4 w-4" />
              Imprimir Lote ({filteredTransfers.length})
            </Link>
          )}

          {isMaster && (
            <Link
              href="/nova-transferencia"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 active:scale-[0.98] sm:text-sm"
            >
              <PlusCircle className="h-4 w-4" />
              Nova Transferência
            </Link>
          )}
        </div>
      </div>

      {/* Cards de Status (clicáveis como filtro rápido) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {STATUS_ORDER.map((statusKey) => {
          const meta = STATUS_META[statusKey];
          const active = statusFilter === statusKey && !onlyChanges;
          const count = counts[statusKey as keyof typeof counts] ?? 0;

          return (
            <button
              key={statusKey}
              type="button"
              onClick={() => {
                setOnlyChanges(false);
                setStatusFilter(active ? "" : statusKey);
              }}
              className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                active
                  ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`text-xs font-semibold ${
                    active ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  {meta.label}
                </span>
                <span
                  className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`}
                />
              </div>
              <span className="mt-1.5 text-2xl font-bold">{count}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            setOnlyChanges((prev) => !prev);
          }}
          className={`col-span-2 flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] sm:col-span-1 ${
            onlyChanges
              ? "border-orange-600 bg-orange-600 text-white shadow-sm"
              : counts.alteradas > 0
              ? "border-orange-300 bg-orange-50/70 text-orange-950 hover:bg-orange-50"
              : "border-slate-200 bg-white text-slate-900 hover:border-slate-300"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <span
              className={`text-xs font-semibold ${
                onlyChanges
                  ? "text-orange-100"
                  : counts.alteradas > 0
                  ? "text-orange-800"
                  : "text-slate-500"
              }`}
            >
              Alteradas pela loja
            </span>
            <AlertTriangle
              className={`h-4 w-4 ${
                onlyChanges
                  ? "text-white"
                  : counts.alteradas > 0
                  ? "text-orange-600"
                  : "text-slate-400"
              }`}
            />
          </div>
          <span className="mt-1.5 text-2xl font-bold">{counts.alteradas}</span>
        </button>
      </div>

      {/* Barra de Filtros */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
        <div className="flex items-center justify-between sm:hidden">
          <button
            type="button"
            onClick={() => setShowFiltersMobile((v) => !v)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"
          >
            <Filter className="h-4 w-4" />
            Filtros
            {(originFilter || destFilter || statusFilter || dateFilter || onlyChanges) && (
              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] text-white">
                Ativos
              </span>
            )}
          </button>
          {(originFilter || destFilter || statusFilter || dateFilter || onlyChanges) && (
            <button
              type="button"
              onClick={() => {
                setOriginFilter("");
                setDestFilter("");
                setStatusFilter("");
                setDateFilter("");
                setOnlyChanges(false);
              }}
              className="text-xs font-semibold text-slate-500 underline"
            >
              Limpar
            </button>
          )}
        </div>

        <div
          className={`${
            showFiltersMobile ? "mt-3 grid" : "hidden sm:grid"
          } grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5`}
        >
          {isMaster && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Loja Origem (DE)
              </label>
              <select
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="">Todas as origens</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sigla} — {s.nome_exibicao}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Loja Destino (PARA)
            </label>
            <select
              value={destFilter}
              onChange={(e) => setDestFilter(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              <option value="">Todos os destinos</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sigla} — {s.nome_exibicao}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Data do Pedido
            </label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "" | TransferStatus)
              }
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              <option value="">Todos os status</option>
              {isMaster && <option value="rascunho">Rascunho</option>}
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setOriginFilter("");
                setDestFilter("");
                setStatusFilter("");
                setDateFilter("");
                setOnlyChanges(false);
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Limpar filtros
            </button>
          </div>
        </div>
      </div>

      {/* Lista de Transferências */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
          <p className="mt-2 text-sm">Carregando transferências...</p>
        </div>
      ) : filteredTransfers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-16 text-center">
          <Package className="h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-800">
            Nenhuma transferência encontrada
          </h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {isMaster
              ? "Crie uma nova transferência ou ajuste os filtros acima."
              : "Quando o Master enviar uma transferência para sua loja, ela aparecerá automaticamente aqui."}
          </p>
          {isMaster && (
            <Link
              href="/nova-transferencia"
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <PlusCircle className="h-4 w-4" />
              Criar Transferência
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Cards Mobile / Tablet */}
          <div className="grid grid-cols-1 gap-3 lg:hidden">
            {filteredTransfers.map((t) => {
              const summary = summarizeTransferItems(t.items ?? []);
              return (
                <div
                  key={t.id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs ${
                    t.has_store_changes
                      ? "border-orange-300 ring-1 ring-orange-100"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-slate-800">
                        #{formatTransferNumber(t.numero)}
                      </span>
                      <div className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                        <span>{t.origin_store?.sigla ?? "—"}</span>
                        <ArrowRight className="h-4 w-4 text-slate-400" />
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-sm text-white">
                          {t.destination_store?.sigla ?? "—"}
                        </span>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDateBR(t.order_date)}
                    </span>
                  </div>

                  <div className="mt-2.5">
                    <StatusBadge
                      status={t.status}
                      hasStoreChanges={t.has_store_changes}
                      compact
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">
                        SKUs
                      </p>
                      <p className="font-bold text-slate-900">
                        {summary.totalSkusAtivos}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">
                        Unidades
                      </p>
                      <p className="font-bold text-slate-900">
                        {summary.totalUnidadesEnviadas}
                        {summary.totalUnidadesEnviadas !==
                          summary.totalUnidadesSolicitadas && (
                          <span className="ml-1 text-[10px] font-normal text-orange-700 line-through">
                            {summary.totalUnidadesSolicitadas}
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">
                        Impressões
                      </p>
                      <p className="font-bold text-slate-900">{t.print_count}</p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Link
                      href={`/transferencias/${t.id}`}
                      className="flex h-11 items-center justify-center rounded-xl bg-slate-900 text-xs font-semibold text-white active:scale-[0.98]"
                    >
                      {isMaster ? "Ver Detalhes" : "Abrir / Separar"}
                    </Link>
                    <Link
                      href={`/transferencias/${t.id}/imprimir`}
                      className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 active:scale-[0.98]"
                    >
                      <Printer className="h-4 w-4" />
                      Romaneio 80mm
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabela Desktop */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Nº</th>
                  <th className="px-4 py-3">Origem → Destino</th>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">SKUs</th>
                  <th className="px-4 py-3 text-right">Unidades</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransfers.map((t) => {
                  const summary = summarizeTransferItems(t.items ?? []);
                  return (
                    <tr
                      key={t.id}
                      className={`transition hover:bg-slate-50/80 ${
                        t.has_store_changes ? "bg-orange-50/30" : ""
                      }`}
                    >
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-slate-700">
                        #{formatTransferNumber(t.numero)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2 font-bold text-slate-900">
                          <span>{t.origin_store?.sigla ?? "—"}</span>
                          <ArrowRight className="h-4 w-4 text-slate-400" />
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs text-white">
                            {t.destination_store?.sigla ?? "—"}
                          </span>
                        </div>
                        {t.pedido_erp && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            Pedido ERP: {t.pedido_erp}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {formatDateBR(t.order_date)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          status={t.status}
                          hasStoreChanges={t.has_store_changes}
                          compact
                        />
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-800">
                        {summary.totalSkusAtivos}
                        {summary.totalSkusZerados > 0 && (
                          <span className="ml-1 text-xs font-normal text-orange-700">
                            (-{summary.totalSkusZerados})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900">
                        {summary.totalUnidadesEnviadas}
                        {summary.totalUnidadesEnviadas !==
                          summary.totalUnidadesSolicitadas && (
                          <span className="ml-1.5 text-xs font-normal text-orange-700 line-through">
                            {summary.totalUnidadesSolicitadas}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/transferencias/${t.id}`}
                            className="inline-flex h-9 items-center rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            {isMaster ? "Detalhes" : "Separar / Editar"}
                          </Link>
                          <Link
                            href={`/transferencias/${t.id}/imprimir`}
                            title="Imprimir Romaneio 80mm"
                            className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            80mm
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
