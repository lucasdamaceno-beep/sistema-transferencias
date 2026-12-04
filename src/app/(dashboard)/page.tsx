"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckSquare,
  FileEdit,
  Filter,
  Loader2,
  Package,
  PackageCheck,
  PlusCircle,
  Printer,
  RefreshCw,
  Square,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import {
  canPrintRomaneio,
  formatDateBR,
  formatDateTimeBR,
  formatTransferNumber,
  STATUS_META,
  STATUS_ORDER,
  summarizeTransferItems,
} from "@/lib/transfer-utils";
import type { Transfer, TransferDraft, TransferStatus } from "@/types/database";

export default function HomePage() {
  const { profile, stores, isMaster } = useAuth();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [incomingCount, setIncomingCount] = useState(0);
  const [drafts, setDrafts] = useState<TransferDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [originFilter, setOriginFilter] = useState("");
  const [destFilter, setDestFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | TransferStatus>("");
  const [dateFilter, setDateFilter] = useState("");
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const siglaByStoreId = useMemo(
    () => new Map(stores.map((s) => [s.id, s.sigla])),
    [stores]
  );

  const fetchData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      try {
        const supabase = createClient();

        // Para loja, a Home foca nas transferências que SAEM da sua loja (DE = minha loja).
        // As que chegam (PARA = minha loja) ficam na aba "Receber".
        let transfersQuery = supabase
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

        if (!isMaster && profile?.store_id) {
          transfersQuery = transfersQuery.eq("origin_store_id", profile.store_id);
        }

        const draftsPromise = isMaster
          ? supabase
              .from("transfer_drafts")
              .select("*")
              .order("updated_at", { ascending: false })
              .limit(20)
          : Promise.resolve({ data: null, error: null });

        const incomingPromise =
          !isMaster && profile?.store_id
            ? supabase
                .from("transfers")
                .select("*", { count: "exact", head: true })
                .eq("destination_store_id", profile.store_id)
                .eq("status", "enviado")
            : Promise.resolve({ count: 0 });

        const [transfersRes, draftsRes, incomingRes] = await Promise.all([
          transfersQuery,
          draftsPromise,
          incomingPromise,
        ]);

        if (!transfersRes.error && transfersRes.data) {
          setTransfers(transfersRes.data as Transfer[]);
        }
        if (!draftsRes.error && draftsRes.data) {
          setDrafts(draftsRes.data as TransferDraft[]);
        }
        if (typeof incomingRes.count === "number") {
          setIncomingCount(incomingRes.count);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isMaster, profile?.store_id]
  );

  useEffect(() => {
    void fetchData();

    const supabase = createClient();
    const channel = supabase
      .channel("home-transfers-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transfers" },
        () => {
          void fetchData(true);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transfer_items" },
        () => {
          void fetchData(true);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchData]);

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

  const readyToPrintCount = useMemo(
    () => filteredTransfers.filter((t) => canPrintRomaneio(t.status)).length,
    [filteredTransfers]
  );

  const counts = useMemo(() => {
    const base = {
      aguardando_separacao: 0,
      em_separacao: 0,
      aguardando_coleta: 0,
      enviado: 0,
      recebido: 0,
      alteradas: 0,
    };
    for (const t of transfers) {
      if (t.status === "aguardando_separacao") base.aguardando_separacao += 1;
      if (t.status === "em_separacao") base.em_separacao += 1;
      if (t.status === "aguardando_coleta") base.aguardando_coleta += 1;
      if (t.status === "enviado") base.enviado += 1;
      if (t.status === "recebido") base.recebido += 1;
      if (t.has_store_changes) base.alteradas += 1;
    }
    return base;
  }, [transfers]);

  const batchPrintQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (dateFilter) params.set("date", dateFilter);
    if (originFilter) params.set("origin", originFilter);
    else if (!isMaster && profile?.store_id)
      params.set("origin", profile.store_id);
    return params.toString();
  }, [dateFilter, originFilter, isMaster, profile?.store_id]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allFilteredSelected =
    filteredTransfers.length > 0 &&
    filteredTransfers.every((t) => selectedIds.has(t.id));

  function toggleSelectAllFiltered() {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTransfers.map((t) => t.id)));
    }
  }

  async function handleDeleteSingle(t: Transfer) {
    if (!isMaster) return;
    const ok = window.confirm(
      `Excluir definitivamente a transferência #${formatTransferNumber(
        t.numero
      )} (${t.origin_store?.sigla ?? "?"} → ${
        t.destination_store?.sigla ?? "?"
      })?`
    );
    if (!ok) return;

    setDeleting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .delete()
        .eq("id", t.id);
      if (!error) {
        setTransfers((prev) => prev.filter((item) => item.id !== t.id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(t.id);
          return next;
        });
      }
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeleteSelected() {
    if (!isMaster || selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const ok = window.confirm(
      `Excluir definitivamente ${ids.length} transferência(s) selecionada(s)?`
    );
    if (!ok) return;

    setDeleting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("transfers").delete().in("id", ids);
      if (!error) {
        const deletedSet = new Set(ids);
        setTransfers((prev) => prev.filter((t) => !deletedSet.has(t.id)));
        setSelectedIds(new Set());
      }
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeleteDraft(draft: TransferDraft) {
    if (!isMaster) return;
    const ok = window.confirm(
      `Excluir o rascunho completo de ${formatDateBR(draft.order_date)}?`
    );
    if (!ok) return;

    const supabase = createClient();
    const { error } = await supabase
      .from("transfer_drafts")
      .delete()
      .eq("id", draft.id);
    if (!error) {
      setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
    }
  }

  function getPrimaryButtonLabel(status: TransferStatus): string {
    if (isMaster) return "Ver detalhes";
    if (status === "aguardando_separacao") return "Iniciar separação";
    if (status === "em_separacao") return "Continuar separação";
    if (status === "aguardando_coleta") return "Nota / Imprimir / Coletar";
    return "Ver detalhes";
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {isMaster
              ? "Home • Transferências"
              : `Home • Enviar (${profile?.store?.sigla ?? "Minha Loja"})`}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            {isMaster
              ? "Gerencie todos os envios entre lojas e acompanhe alterações em tempo real."
              : "Separe os pedidos abaixo, finalize a separação para imprimir o romaneio e sinalize a coleta."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchData(true)}
            disabled={refreshing}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] sm:text-sm"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Atualizar</span>
          </button>

          {readyToPrintCount > 0 && (
            <Link
              href={`/imprimir-lote${batchPrintQuery ? `?${batchPrintQuery}` : ""}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] sm:text-sm"
            >
              <Printer className="h-4 w-4" />
              Imprimir Lote ({readyToPrintCount})
            </Link>
          )}

          {isMaster && (
            <>
              <Link
                href="/painel"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 sm:text-sm"
              >
                <BarChart3 className="h-4 w-4" />
                Painel
              </Link>
              <Link
                href="/nova-transferencia"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 active:scale-[0.98] sm:text-sm"
              >
                <PlusCircle className="h-4 w-4" />
                Nova Transferência
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Aviso chamativo para a Loja quando houver caixas chegando em "Receber" */}
      {!isMaster && incomingCount > 0 && (
        <Link
          href="/receber"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-xs transition hover:bg-emerald-100/70"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <PackageCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-emerald-950">
                {incomingCount === 1
                  ? "1 transferência chegando na sua loja!"
                  : `${incomingCount} transferências chegando na sua loja!`}
              </p>
              <p className="text-xs text-emerald-800">
                Toque aqui para ver os produtos e confirmar o recebimento.
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-emerald-700" />
        </Link>
      )}

      {/* Rascunhos Unificados (Master) */}
      {isMaster && drafts.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileEdit className="h-4 w-4 text-amber-700" />
              <h2 className="text-sm font-bold text-amber-950">
                Rascunhos Completos em Andamento ({drafts.length})
              </h2>
            </div>
            <span className="text-[11px] font-medium text-amber-800">
              Visível apenas para o Master
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {drafts.map((draft) => {
              const items = Array.isArray(draft.items_json)
                ? draft.items_json
                : [];
              const originSiglas = Array.from(
                new Set(
                  items
                    .map((i) => siglaByStoreId.get(i.origin_store_id))
                    .filter(Boolean)
                )
              );
              const totalUnits = items.reduce(
                (acc, i) => acc + (i.qtd_solicitada || 0),
                0
              );

              return (
                <div
                  key={draft.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                        Pedido {formatDateBR(draft.order_date)}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {items.length} produtos • {totalUnits} un.
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-600">
                      Origens:{" "}
                      <strong>
                        {originSiglas.length > 0
                          ? originSiglas.join(", ")
                          : "—"}
                      </strong>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Salvo em {formatDateTimeBR(draft.updated_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/nova-transferencia?draft=${draft.id}`}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 sm:flex-none"
                    >
                      <FileEdit className="h-3.5 w-3.5" />
                      Continuar Editando
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft(draft)}
                      title="Excluir rascunho"
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Cards de Status (5 etapas + Alteradas pela loja) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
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
          className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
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

      {/* Filtros */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
        <div className="flex items-center justify-between sm:hidden">
          <button
            type="button"
            onClick={() => setShowFiltersMobile((v) => !v)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"
          >
            <Filter className="h-4 w-4" />
            Filtros
            {(originFilter ||
              destFilter ||
              statusFilter ||
              dateFilter ||
              onlyChanges) && (
              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] text-white">
                Ativos
              </span>
            )}
          </button>
          {(originFilter ||
            destFilter ||
            statusFilter ||
            dateFilter ||
            onlyChanges) && (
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
              Etapa
            </label>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "" | TransferStatus)
              }
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              <option value="">Todas as etapas</option>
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

      {/* Barra de Exclusão em Lote (Master) */}
      {isMaster && selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
          <span className="text-xs font-bold text-red-900 sm:text-sm">
            {selectedIds.size} transferência(s) selecionada(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="h-9 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Limpar seleção
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteSelected()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Excluir selecionadas ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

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
              : "Quando houver pedidos para sua loja separar, eles aparecerão automaticamente aqui."}
          </p>
        </div>
      ) : (
        <>
          {/* Cards Mobile */}
          <div className="grid grid-cols-1 gap-3 lg:hidden">
            {filteredTransfers.map((t) => {
              const summary = summarizeTransferItems(t.items ?? []);
              const isSelected = selectedIds.has(t.id);
              const showPrint = canPrintRomaneio(t.status);

              return (
                <div
                  key={t.id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs ${
                    isSelected
                      ? "border-red-300 ring-1 ring-red-100"
                      : t.has_store_changes
                      ? "border-orange-300 ring-1 ring-orange-100"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isMaster && (
                        <button
                          type="button"
                          onClick={() => toggleSelect(t.id)}
                          aria-label="Selecionar transferência"
                          className="text-slate-500"
                        >
                          {isSelected ? (
                            <CheckSquare className="h-5 w-5 text-red-600" />
                          ) : (
                            <Square className="h-5 w-5" />
                          )}
                        </button>
                      )}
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
                      collectedByName={t.collected_by_name}
                      receivedByName={t.received_by_name}
                      compact
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">
                        Produtos
                      </p>
                      <p className="font-bold text-slate-900">
                        {summary.totalSkusAtivos}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">
                        Qtd. confirmada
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
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <Link
                      href={`/transferencias/${t.id}`}
                      className="flex h-11 flex-1 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white active:scale-[0.98]"
                    >
                      {getPrimaryButtonLabel(t.status)}
                    </Link>

                    {showPrint && (
                      <Link
                        href={`/transferencias/${t.id}/imprimir`}
                        className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 active:scale-[0.98]"
                      >
                        <Printer className="h-4 w-4" />
                        80mm
                      </Link>
                    )}

                    {isMaster && (
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => void handleDeleteSingle(t)}
                        aria-label="Excluir transferência"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 active:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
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
                  {isMaster && (
                    <th className="w-10 px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={toggleSelectAllFiltered}
                        title="Selecionar todas"
                        className="inline-flex items-center justify-center text-slate-500 hover:text-slate-900"
                      >
                        {allFilteredSelected ? (
                          <CheckSquare className="h-4 w-4 text-red-600" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="px-4 py-3">Nº</th>
                  <th className="px-4 py-3">Origem → Destino</th>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Etapa / Situação</th>
                  <th className="px-4 py-3 text-right">Produtos</th>
                  <th className="px-4 py-3 text-right">Qtd. confirmada</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransfers.map((t) => {
                  const summary = summarizeTransferItems(t.items ?? []);
                  const isSelected = selectedIds.has(t.id);
                  const showPrint = canPrintRomaneio(t.status);

                  return (
                    <tr
                      key={t.id}
                      className={`transition hover:bg-slate-50/80 ${
                        isSelected
                          ? "bg-red-50/40"
                          : t.has_store_changes
                          ? "bg-orange-50/30"
                          : ""
                      }`}
                    >
                      {isMaster && (
                        <td className="px-4 py-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => toggleSelect(t.id)}
                            aria-label={`Selecionar #${formatTransferNumber(
                              t.numero
                            )}`}
                            className="inline-flex items-center justify-center text-slate-400 hover:text-slate-800"
                          >
                            {isSelected ? (
                              <CheckSquare className="h-4 w-4 text-red-600" />
                            ) : (
                              <Square className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                      )}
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
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {formatDateBR(t.order_date)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          status={t.status}
                          hasStoreChanges={t.has_store_changes}
                          collectedByName={t.collected_by_name}
                          receivedByName={t.received_by_name}
                          compact
                        />
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-800">
                        {summary.totalSkusAtivos}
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
                            {getPrimaryButtonLabel(t.status)}
                          </Link>
                          {showPrint && (
                            <Link
                              href={`/transferencias/${t.id}/imprimir`}
                              title="Imprimir Romaneio 80mm"
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              80mm
                            </Link>
                          )}
                          {isMaster && (
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => void handleDeleteSingle(t)}
                              title="Excluir transferência"
                              className="inline-flex h-9 items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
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
