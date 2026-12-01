"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  Send,
  Save,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import {
  getTodayIsoLocal,
  groupDraftLinesByDestination,
  sortDraftLines,
  type DraftLineItem,
  type DraftSortMode,
} from "@/lib/transfer-utils";
import type { Product } from "@/types/database";

export default function NovaTransferenciaPage() {
  const router = useRouter();
  const { profile, stores, isMaster } = useAuth();

  const [originStoreId, setOriginStoreId] = useState("");
  const [orderDate, setOrderDate] = useState(getTodayIsoLocal());
  const [observacaoMaster, setObservacaoMaster] = useState("");

  // Linha em digitação
  const [codigoInput, setCodigoInput] = useState("");
  const [descricaoInput, setDescricaoInput] = useState("");
  const [qtdInput, setQtdInput] = useState("1");
  const [destStoreId, setDestStoreId] = useState("");

  // Busca automática de produto
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<
    "idle" | "found" | "not_found"
  >("idle");
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Lista de itens lançados
  const [lines, setLines] = useState<DraftLineItem[]>([]);
  const [sortMode, setSortMode] = useState<DraftSortMode>("qty_desc_dest_asc");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const codeRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);

  const activeStores = useMemo(
    () => stores.filter((s) => s.ativo),
    [stores]
  );

  const destinationOptions = useMemo(
    () => activeStores.filter((s) => s.id !== originStoreId),
    [activeStores, originStoreId]
  );

  useEffect(() => {
    if (!originStoreId && activeStores.length > 0) {
      const ita = activeStores.find((s) => s.sigla === "ITA");
      setOriginStoreId(ita?.id ?? activeStores[0].id);
    }
  }, [activeStores, originStoreId]);

  useEffect(() => {
    if (destStoreId && destStoreId === originStoreId) {
      setDestStoreId("");
    }
  }, [originStoreId, destStoreId]);

  // Lookup automático ao digitar código ou nome do produto
  useEffect(() => {
    const query = codigoInput.trim();
    if (!query) {
      setDescricaoInput("");
      setLookupStatus("idle");
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLookingUp(true);
      try {
        const supabase = createClient();

        // 1. Busca exata por código primeiro
        const { data: exact } = await supabase
          .from("products")
          .select("codigo, descricao, emb, ncm")
          .eq("codigo", query)
          .maybeSingle();

        if (cancelled) return;

        if (exact) {
          setDescricaoInput(exact.descricao);
          setLookupStatus("found");
          setSuggestions([]);
          setShowSuggestions(false);
          return;
        }

        // 2. Se não for exato, sugere por prefixo de código ou texto na descrição
        const isNumeric = /^\d+$/.test(query);
        const searchQuery = isNumeric
          ? supabase
              .from("products")
              .select("codigo, descricao, emb, ncm")
              .like("codigo", `${query}%`)
              .limit(8)
          : supabase
              .from("products")
              .select("codigo, descricao, emb, ncm")
              .ilike("descricao", `%${query}%`)
              .limit(8);

        const { data: matches } = await searchQuery;
        if (cancelled) return;

        const list = (matches ?? []) as Product[];
        setSuggestions(list);
        setShowSuggestions(list.length > 0);
        setLookupStatus(list.length > 0 ? "idle" : "not_found");
        if (list.length === 0) {
          setDescricaoInput("");
        }
      } finally {
        if (!cancelled) setLookingUp(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [codigoInput]);

  function selectSuggestion(product: Product) {
    setCodigoInput(product.codigo);
    setDescricaoInput(product.descricao);
    setLookupStatus("found");
    setSuggestions([]);
    setShowSuggestions(false);
    qtyRef.current?.focus();
    qtyRef.current?.select();
  }

  function handleAddLine(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const codigo = codigoInput.trim();
    const descricao = descricaoInput.trim();
    const qtd = Number.parseInt(qtdInput, 10);

    if (!originStoreId) {
      setError("Selecione a Loja Origem.");
      return;
    }
    if (!codigo) {
      setError("Informe o código do produto.");
      codeRef.current?.focus();
      return;
    }
    if (!descricao) {
      setError(
        `Código "${codigo}" não encontrado no catálogo CSV. Verifique o código ou atualize o catálogo CSV.`
      );
      codeRef.current?.focus();
      return;
    }
    if (!Number.isInteger(qtd) || qtd < 1) {
      setError("A quantidade deve ser um número inteiro maior ou igual a 1.");
      qtyRef.current?.focus();
      return;
    }
    if (!destStoreId) {
      setError("Selecione a Loja de Destino (PARA).");
      return;
    }
    if (destStoreId === originStoreId) {
      setError("A loja de destino deve ser diferente da loja de origem.");
      return;
    }

    // Se já existe mesmo código + mesmo destino na grade, soma a quantidade automaticamente
    setLines((prev) => {
      const existingIdx = prev.findIndex(
        (item) =>
          item.product_codigo === codigo &&
          item.destination_store_id === destStoreId
      );
      if (existingIdx !== -1) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          qtd_solicitada: updated[existingIdx].qtd_solicitada + qtd,
        };
        return updated;
      }
      return [
        ...prev,
        {
          tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          product_codigo: codigo,
          product_descricao: descricao,
          qtd_solicitada: qtd,
          destination_store_id: destStoreId,
        },
      ];
    });

    setCodigoInput("");
    setDescricaoInput("");
    setQtdInput("1");
    setLookupStatus("idle");
    setSuggestions([]);
    setShowSuggestions(false);
    codeRef.current?.focus();
  }

  function removeLine(tempId: string) {
    setLines((prev) => prev.filter((item) => item.tempId !== tempId));
  }

  function updateLineQty(tempId: string, newQty: number) {
    if (!Number.isInteger(newQty) || newQty < 1) return;
    setLines((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, qtd_solicitada: newQty } : item
      )
    );
  }

  function updateLineDestination(tempId: string, newDestId: string) {
    setLines((prev) =>
      prev.map((item) =>
        item.tempId === tempId
          ? { ...item, destination_store_id: newDestId }
          : item
      )
    );
  }

  const storeById = useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const siglaByStoreId = useMemo(
    () => new Map(stores.map((s) => [s.id, s.sigla])),
    [stores]
  );

  const displayedLines = useMemo(
    () => sortDraftLines(lines, sortMode, siglaByStoreId),
    [lines, sortMode, siglaByStoreId]
  );

  const groupedPreview = useMemo(() => {
    if (!originStoreId || displayedLines.length === 0) return [];
    try {
      const grouped = groupDraftLinesByDestination(originStoreId, displayedLines);
      return grouped.sort((a, b) => {
        const sA = siglaByStoreId.get(a.destination_store_id) ?? "";
        const sB = siglaByStoreId.get(b.destination_store_id) ?? "";
        return sA.localeCompare(sB, "pt-BR");
      });
    } catch {
      return [];
    }
  }, [originStoreId, displayedLines, siglaByStoreId]);

  const totalUnitsAll = useMemo(
    () => lines.reduce((sum, l) => sum + l.qtd_solicitada, 0),
    [lines]
  );

  async function handleSaveTransfers(publishStatus: "criado" | "rascunho") {
    setError(null);

    if (!originStoreId || !orderDate) {
      setError("Informe a Loja Origem e a Data do Pedido.");
      return;
    }
    if (lines.length === 0) {
      setError("Adicione pelo menos um produto antes de salvar.");
      return;
    }

    let batches;
    try {
      batches = groupDraftLinesByDestination(originStoreId, displayedLines);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro de validação.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      for (const batch of batches) {
        const { data: createdTransfer, error: transferErr } = await supabase
          .from("transfers")
          .insert({
            origin_store_id: originStoreId,
            destination_store_id: batch.destination_store_id,
            order_date: orderDate,
            observacao_master: observacaoMaster.trim(),
            status: publishStatus,
            has_store_changes: false,
            created_by: profile?.id ?? null,
            created_by_email: profile?.email ?? "",
          })
          .select("id")
          .single();

        if (transferErr || !createdTransfer) {
          throw new Error(
            transferErr?.message ?? "Erro ao criar cabeçalho da transferência."
          );
        }

        const itemsPayload = batch.items.map((item, idx) => ({
          transfer_id: createdTransfer.id,
          product_codigo: item.product_codigo,
          product_descricao: item.product_descricao,
          qtd_solicitada: item.qtd_solicitada,
          qtd_enviada: item.qtd_solicitada,
          conferido: false,
          removido: false,
          observacao_loja: "",
          alterado_pela_loja: false,
          sort_order: idx,
        }));

        const { error: itemsErr } = await supabase
          .from("transfer_items")
          .insert(itemsPayload);

        if (itemsErr) {
          throw new Error(itemsErr.message);
        }
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao salvar transferências no banco."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!isMaster) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Apenas o usuário <strong>Master</strong> pode criar novas
        transferências.{" "}
        <Link href="/" className="font-semibold underline">
          Voltar ao painel
        </Link>
      </div>
    );
  }

  const originStore = storeById.get(originStoreId);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Painel
          </Link>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Nova Transferência
          </h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Lance os itens da loja de origem para um ou mais destinos — o sistema
            gera automaticamente 1 romaneio por destino.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Passo 1: Cabeçalho Origem + Data */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Loja Origem (DE) *
            </label>
            <select
              value={originStoreId}
              onChange={(e) => setOriginStoreId(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              {activeStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sigla} — {s.nome_exibicao} (BPCS {s.bpcs})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Data do Pedido *
            </label>
            <input
              type="date"
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Observação do Master (opcional)
            </label>
            <input
              type="text"
              value={observacaoMaster}
              onChange={(e) => setObservacaoMaster(e.target.value)}
              placeholder="Ex: Prioridade malote da tarde"
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Passo 2: Formulário Rápido de Adição de Produto */}
      <form
        onSubmit={handleAddLine}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <h2 className="mb-3 text-sm font-bold text-slate-900">
          Adicionar Produto
        </h2>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {/* Código */}
          <div className="relative lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Código ou Busca
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={codeRef}
                type="text"
                inputMode="search"
                value={codigoInput}
                onChange={(e) => setCodigoInput(e.target.value)}
                onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                placeholder="Ex: 90363 ou nome..."
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 text-sm font-semibold text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
              />
              {lookingUp && (
                <Loader2 className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
              )}
              {!lookingUp && lookupStatus === "found" && (
                <CheckCircle2 className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
              )}
            </div>

            {/* Dropdown de sugestões */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                {suggestions.map((p) => (
                  <button
                    key={p.codigo}
                    type="button"
                    onClick={() => selectSuggestion(p)}
                    className="flex w-full items-start gap-2 border-b border-slate-100 px-3 py-2.5 text-left text-xs hover:bg-slate-50 last:border-b-0"
                  >
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-900">
                      {p.codigo}
                    </span>
                    <span className="line-clamp-2 text-slate-700">
                      {p.descricao}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Descrição Automática */}
          <div className="lg:col-span-4">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Descrição do Produto (automática)
            </label>
            <input
              type="text"
              readOnly
              value={descricaoInput}
              placeholder={
                lookupStatus === "not_found"
                  ? "Código não encontrado no catálogo CSV"
                  : "Preenchida automaticamente pelo código..."
              }
              className={`h-11 w-full rounded-xl border px-3 text-sm ${
                lookupStatus === "found"
                  ? "border-emerald-300 bg-emerald-50/50 font-medium text-slate-900"
                  : lookupStatus === "not_found"
                  ? "border-red-300 bg-red-50 text-red-700"
                  : "border-slate-200 bg-slate-50 text-slate-500"
              }`}
            />
          </div>

          {/* Quantidade */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Qtd.
              </label>
              <input
                ref={qtyRef}
                type="number"
                inputMode="numeric"
                min={1}
                value={qtdInput}
                onChange={(e) => setQtdInput(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-bold text-slate-900 outline-none focus:border-slate-900"
              />
            </div>

            {/* Destino */}
            <div className="lg:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                PARA (Destino)
              </label>
              <select
                value={destStoreId}
                onChange={(e) => setDestStoreId(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-900"
              >
                <option value="">Selecione...</option>
                {destinationOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sigla}
                    {s.nome_exibicao !== `Loja ${s.sigla}` &&
                    s.nome_exibicao !== s.sigla
                      ? ` (${s.nome_exibicao})`
                      : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Botão Adicionar */}
            <div className="col-span-2 flex items-end lg:col-span-4">
              <button
                type="submit"
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Passo 3: Grade + Resumo Agrupado por Destino */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Lista de Itens */}
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Itens na Lista ({lines.length})
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  Total:{" "}
                  <strong className="text-slate-900">{totalUnitsAll}</strong> un.
                </span>
              </div>

              {lines.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <select
                    aria-label="Ordenar lista de itens"
                    value={sortMode}
                    onChange={(e) =>
                      setSortMode(e.target.value as DraftSortMode)
                    }
                    className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-slate-900"
                  >
                    <option value="qty_desc_dest_asc">
                      Maior Qtd. → PARA (A–Z)
                    </option>
                    <option value="dest_asc_qty_desc">
                      PARA (A–Z) → Maior Qtd.
                    </option>
                    <option value="insertion">Ordem de lançamento</option>
                  </select>
                </div>
              )}
            </div>

            {lines.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-slate-400">
                Digite um código acima e pressione <strong>Enter</strong> para
                montar a lista de transferência.
              </div>
            ) : (
              <>
                {/* Cards Mobile */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {displayedLines.map((line) => (
                    <div key={line.tempId} className="space-y-2 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                            {line.product_codigo}
                          </span>
                          <p className="mt-1 text-sm font-medium text-slate-900">
                            {line.product_descricao}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeLine(line.tempId)}
                          aria-label="Remover item"
                          className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-semibold uppercase text-slate-400">
                            Qtd.
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            value={line.qtd_solicitada}
                            onChange={(e) =>
                              updateLineQty(
                                line.tempId,
                                Number.parseInt(e.target.value, 10)
                              )
                            }
                            className="mt-0.5 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-center text-sm font-bold"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold uppercase text-slate-400">
                            PARA
                          </label>
                          <select
                            value={line.destination_store_id}
                            onChange={(e) =>
                              updateLineDestination(line.tempId, e.target.value)
                            }
                            className="mt-0.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-semibold"
                          >
                            {destinationOptions.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.sigla}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Tabela Desktop */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <th className="px-4 py-2.5">Código</th>
                        <th className="px-4 py-2.5">Produto</th>
                        <th className="w-24 px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => setSortMode("qty_desc_dest_asc")}
                            title="Ordenar por maior quantidade primeiro e depois PARA (A–Z)"
                            className={`inline-flex items-center gap-1 uppercase transition hover:text-slate-900 ${
                              sortMode === "qty_desc_dest_asc"
                                ? "font-extrabold text-slate-900"
                                : ""
                            }`}
                          >
                            Qtd.
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="w-32 px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSortMode((prev) =>
                                prev === "dest_asc_qty_desc"
                                  ? "qty_desc_dest_asc"
                                  : "dest_asc_qty_desc"
                              )
                            }
                            title="Alternar ordenação da coluna PARA (A–Z / Maior Qtd.)"
                            className={`inline-flex items-center gap-1 uppercase transition hover:text-slate-900 ${
                              sortMode === "dest_asc_qty_desc"
                                ? "font-extrabold text-slate-900"
                                : ""
                            }`}
                          >
                            PARA
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="w-12 px-3 py-2.5" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedLines.map((line) => (
                        <tr key={line.tempId} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-xs font-bold text-slate-800">
                            {line.product_codigo}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-medium text-slate-900">
                            {line.product_descricao}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={1}
                              value={line.qtd_solicitada}
                              onChange={(e) =>
                                updateLineQty(
                                  line.tempId,
                                  Number.parseInt(e.target.value, 10)
                                )
                              }
                              className="h-9 w-20 rounded-lg border border-slate-300 px-2 text-center text-sm font-bold"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={line.destination_store_id}
                              onChange={(e) =>
                                updateLineDestination(
                                  line.tempId,
                                  e.target.value
                                )
                              }
                              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                            >
                              {destinationOptions.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.sigla}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeLine(line.tempId)}
                              aria-label="Remover"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Resumo por Destino + Ações */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Romaneios que serão gerados ({groupedPreview.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Cada destino vira um romaneio separado para facilitar a separação
              e impressão na caixa.
            </p>

            {groupedPreview.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-400">
                Nenhum destino na lista ainda.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {groupedPreview.map((group) => {
                  const dest = storeById.get(group.destination_store_id);
                  return (
                    <li
                      key={group.destination_store_id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <span>{originStore?.sigla ?? "DE"}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-white">
                          {dest?.sigla ?? "PARA"}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-slate-900">
                          {group.totalUnits} un.
                        </span>
                        <span className="ml-1.5 text-slate-500">
                          ({group.totalSkus} SKUs)
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={submitting || lines.length === 0}
                onClick={() => void handleSaveTransfers("criado")}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Criar e Enviar para Loja ({groupedPreview.length})
              </button>

              <button
                type="button"
                disabled={submitting || lines.length === 0}
                onClick={() => void handleSaveTransfers("rascunho")}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                Salvar como Rascunho (só Master vê)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
