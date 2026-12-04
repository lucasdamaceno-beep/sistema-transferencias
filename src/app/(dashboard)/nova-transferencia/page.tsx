"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  FileEdit,
  Loader2,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import {
  getStoreColorStyle,
  getTodayIsoLocal,
  groupMultiOriginDraftLines,
  sortDraftLines,
  sortStoresByDisplayOrder,
  STORE_COLOR_LEGEND,
  type DraftSortMode,
} from "@/lib/transfer-utils";
import type { Product, TransferDraft, UnifiedDraftItem } from "@/types/database";

function NovaTransferenciaContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftParamId = searchParams.get("draft");
  const { profile, stores, isMaster } = useAuth();

  const [draftId, setDraftId] = useState<string | null>(draftParamId);
  const [loadingDraft, setLoadingDraft] = useState(Boolean(draftParamId));

  const [activeOriginId, setActiveOriginId] = useState("");
  const [orderDate, setOrderDate] = useState(getTodayIsoLocal());
  const [observacaoMaster, setObservacaoMaster] = useState("");

  // Linha em digitação na aba ativa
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

  // Lista unificada de itens de TODAS as lojas (abas)
  const [allLines, setAllLines] = useState<UnifiedDraftItem[]>([]);
  const [sortMode, setSortMode] = useState<DraftSortMode>("qty_desc_dest_asc");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const codeRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);

  const activeStores = useMemo(
    () => sortStoresByDisplayOrder(stores.filter((s) => s.ativo)),
    [stores]
  );

  const storeById = useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const siglaByStoreId = useMemo(
    () => new Map(stores.map((s) => [s.id, s.sigla])),
    [stores]
  );

  const destinationOptions = useMemo(
    () => activeStores.filter((s) => s.id !== activeOriginId),
    [activeStores, activeOriginId]
  );

  // Define aba inicial (ITA ou primeira loja)
  useEffect(() => {
    if (!activeOriginId && activeStores.length > 0) {
      const ita = activeStores.find((s) => s.sigla === "ITA");
      setActiveOriginId(ita?.id ?? activeStores[0].id);
    }
  }, [activeStores, activeOriginId]);

  // Carrega rascunho unificado se veio via ?draft=<id>
  useEffect(() => {
    if (!draftParamId) {
      setLoadingDraft(false);
      return;
    }

    let cancelled = false;
    async function loadExistingDraft() {
      setLoadingDraft(true);
      try {
        const supabase = createClient();
        const { data, error: fetchErr } = await supabase
          .from("transfer_drafts")
          .select("*")
          .eq("id", draftParamId)
          .maybeSingle();

        if (cancelled) return;
        if (fetchErr || !data) {
          setError("Rascunho não encontrado ou já foi enviado.");
          return;
        }

        const draft = data as TransferDraft;
        setDraftId(draft.id);
        setOrderDate(draft.order_date || getTodayIsoLocal());
        setObservacaoMaster(draft.observacao_master ?? "");

        const loadedItems = Array.isArray(draft.items_json)
          ? (draft.items_json as UnifiedDraftItem[])
          : [];
        setAllLines(loadedItems);

        if (loadedItems.length > 0 && loadedItems[0].origin_store_id) {
          setActiveOriginId(loadedItems[0].origin_store_id);
        }
      } finally {
        if (!cancelled) setLoadingDraft(false);
      }
    }

    void loadExistingDraft();
    return () => {
      cancelled = true;
    };
  }, [draftParamId]);

  // Se o destino selecionado ficou igual à aba de origem atual, limpa
  useEffect(() => {
    if (destStoreId && destStoreId === activeOriginId) {
      setDestStoreId("");
    }
  }, [activeOriginId, destStoreId]);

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
    setSuccessMsg(null);

    const codigo = codigoInput.trim();
    const descricao = descricaoInput.trim();
    const qtd = Number.parseInt(qtdInput, 10);

    if (!activeOriginId) {
      setError("Selecione uma aba de Loja Origem.");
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
    if (destStoreId === activeOriginId) {
      setError("A loja de destino deve ser diferente da loja de origem.");
      return;
    }

    setAllLines((prev) => {
      const existingIdx = prev.findIndex(
        (item) =>
          item.origin_store_id === activeOriginId &&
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
          origin_store_id: activeOriginId,
          destination_store_id: destStoreId,
          product_codigo: codigo,
          product_descricao: descricao,
          qtd_solicitada: qtd,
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
    setAllLines((prev) => prev.filter((item) => item.tempId !== tempId));
  }

  function updateLineQty(tempId: string, newQty: number) {
    if (!Number.isInteger(newQty) || newQty < 1) return;
    setAllLines((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, qtd_solicitada: newQty } : item
      )
    );
  }

  function updateLineDestination(tempId: string, newDestId: string) {
    setAllLines((prev) =>
      prev.map((item) =>
        item.tempId === tempId
          ? { ...item, destination_store_id: newDestId }
          : item
      )
    );
  }

  // Contagem de itens por aba (origem)
  const countsByOrigin = useMemo(() => {
    const map = new Map<string, { skus: number; units: number }>();
    for (const line of allLines) {
      const current = map.get(line.origin_store_id) ?? { skus: 0, units: 0 };
      current.skus += 1;
      current.units += line.qtd_solicitada;
      map.set(line.origin_store_id, current);
    }
    return map;
  }, [allLines]);

  // Itens da aba ativa, ordenados conforme modo selecionado
  const currentTabLines = useMemo(() => {
    const filtered = allLines.filter(
      (line) => line.origin_store_id === activeOriginId
    );
    return sortDraftLines(
      filtered,
      sortMode,
      siglaByStoreId
    ) as UnifiedDraftItem[];
  }, [allLines, activeOriginId, sortMode, siglaByStoreId]);

  const currentTabUnits = useMemo(
    () => currentTabLines.reduce((sum, l) => sum + l.qtd_solicitada, 0),
    [currentTabLines]
  );

  const totalUnitsAllTabs = useMemo(
    () => allLines.reduce((sum, l) => sum + l.qtd_solicitada, 0),
    [allLines]
  );

  // Todos os itens de todas as abas ordenados para geração dos romaneios
  const sortedAllLines = useMemo(() => {
    return sortDraftLines(
      allLines,
      sortMode,
      siglaByStoreId
    ) as UnifiedDraftItem[];
  }, [allLines, sortMode, siglaByStoreId]);

  const allBatchesPreview = useMemo(() => {
    if (sortedAllLines.length === 0) return [];
    try {
      return groupMultiOriginDraftLines(sortedAllLines, siglaByStoreId);
    } catch {
      return [];
    }
  }, [sortedAllLines, siglaByStoreId]);

  // Salva tudo em 1 único rascunho unificado (sem dividir loja a loja)
  async function handleSaveUnifiedDraft() {
    setError(null);
    setSuccessMsg(null);

    if (!orderDate) {
      setError("Informe a Data do Pedido.");
      return;
    }
    if (allLines.length === 0) {
      setError("Adicione pelo menos um produto em alguma aba antes de salvar o rascunho.");
      return;
    }

    setSavingDraft(true);
    try {
      const supabase = createClient();
      const payload = {
        order_date: orderDate,
        observacao_master: observacaoMaster.trim(),
        items_json: allLines,
        created_by: profile?.id ?? null,
        created_by_email: profile?.email ?? "",
      };

      if (draftId) {
        const { error: updErr } = await supabase
          .from("transfer_drafts")
          .update(payload)
          .eq("id", draftId);
        if (updErr) throw new Error(updErr.message);
      } else {
        const { data: created, error: insErr } = await supabase
          .from("transfer_drafts")
          .insert(payload)
          .select("id")
          .single();
        if (insErr || !created) {
          throw new Error(
            insErr?.message ??
              "Erro ao salvar rascunho. Verifique se a migração SQL de rascunhos (migration_003) foi executada no Supabase."
          );
        }
        setDraftId(created.id);
        router.replace(`/nova-transferencia?draft=${created.id}`);
      }

      setSuccessMsg(
        `Rascunho completo salvo (${countsByOrigin.size} loja(s), ${allLines.length} itens, ${totalUnitsAllTabs} un.)! Você pode sair e continuar editando tudo junto depois.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar rascunho."
      );
    } finally {
      setSavingDraft(false);
    }
  }

  // Envia TODAS as abas para as respectivas lojas (gera romaneios com status 'criado')
  async function handlePublishAll() {
    setError(null);
    setSuccessMsg(null);

    if (!orderDate) {
      setError("Informe a Data do Pedido.");
      return;
    }
    if (sortedAllLines.length === 0) {
      setError("Adicione pelo menos um produto antes de enviar.");
      return;
    }

    let batches;
    try {
      batches = groupMultiOriginDraftLines(sortedAllLines, siglaByStoreId);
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
            origin_store_id: batch.origin_store_id,
            destination_store_id: batch.destination_store_id,
            order_date: orderDate,
            observacao_master: observacaoMaster.trim(),
            status: "aguardando_separacao",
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

        if (itemsErr) throw new Error(itemsErr.message);
      }

      // Se estava editando um rascunho salvo, remove após publicar tudo
      if (draftId) {
        await supabase.from("transfer_drafts").delete().eq("id", draftId);
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao enviar transferências para as lojas."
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

  if (loadingDraft) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
        <p className="mt-2 text-sm">Carregando rascunho completo...</p>
      </div>
    );
  }

  const activeOriginStore = storeById.get(activeOriginId);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Painel
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {draftId ? "Editando Rascunho Completo" : "Nova Transferência"}
            </h1>
            {draftId && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                <FileEdit className="h-3 w-3" />
                Rascunho salvo
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 sm:text-sm">
            Alterne entre as abas das lojas abaixo para montar todas as origens
            ao mesmo tempo — igual à planilha.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Passo 1: Data + Observação Global */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

        {/* Abas de Todas as Lojas / ERs (Origem) — ordem fixa, cores agrupadas e botões do mesmo tamanho */}
        <div className="mt-4 border-t border-slate-100 pt-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Abas de Loja Origem (DE)
              </span>
              <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold text-slate-500">
                {STORE_COLOR_LEGEND.map((item) => (
                  <span key={item.group} className="inline-flex items-center gap-1">
                    <span className={`h-2 w-2 rounded-full ${item.dotClass}`} />
                    {item.groupLabel}
                  </span>
                ))}
              </div>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {countsByOrigin.size} loja(s) com itens •{" "}
              <strong className="text-slate-900">
                {totalUnitsAllTabs} un.
              </strong>{" "}
              no total
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12">
            {activeStores.map((store) => {
              const isSelected = store.id === activeOriginId;
              const stats = countsByOrigin.get(store.id);
              const color = getStoreColorStyle(store.sigla);

              return (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => setActiveOriginId(store.id)}
                  className={`relative flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-extrabold transition active:scale-[0.98] ${
                    isSelected
                      ? color.selectedClass
                      : stats
                      ? color.hasItemsClass
                      : color.idleClass
                  }`}
                >
                  <span className="truncate">{store.sigla}</span>
                  {stats && (
                    <span
                      className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-extrabold ${
                        isSelected
                          ? "bg-white text-slate-900"
                          : color.badgeIdleClass
                      }`}
                    >
                      {stats.skus}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Passo 2: Formulário Rápido de Adição de Produto (para a aba ativa) */}
      <form
        onSubmit={handleAddLine}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            Adicionar Produto saindo de{" "}
            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-white">
              {activeOriginStore?.sigla ?? "—"}
            </span>
          </h2>
          {activeOriginStore && (
            <span className="text-xs text-slate-500">
              {activeOriginStore.nome_exibicao} • BPCS {activeOriginStore.bpcs}
            </span>
          )}
        </div>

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

          {/* Quantidade + Destino + Adicionar */}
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

      {/* Passo 3: Grade da Aba Atual + Resumo Completo de Todas as Lojas */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Itens da Aba Ativa */}
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Itens de {activeOriginStore?.sigla ?? "—"} (
                  {currentTabLines.length})
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  Subtotal aba:{" "}
                  <strong className="text-slate-900">{currentTabUnits}</strong>{" "}
                  un.
                </span>
              </div>

              {currentTabLines.length > 0 && (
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

            {currentTabLines.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-slate-400">
                Nenhum item lançado para{" "}
                <strong>{activeOriginStore?.sigla ?? "esta loja"}</strong>.
                Digite um código acima ou clique em outra aba de loja.
              </div>
            ) : (
              <>
                {/* Cards Mobile */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {currentTabLines.map((line) => (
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
                      {currentTabLines.map((line) => (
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

        {/* Resumo Completo de TODAS as Abas + Salvar Rascunho Unificado / Enviar */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Resumo Geral ({allBatchesPreview.length} romaneio
              {allBatchesPreview.length === 1 ? "" : "s"})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Soma de todas as abas. Salve como rascunho único para editar tudo
              junto depois, ou envie para gerar os romaneios nas lojas.
            </p>

            {allBatchesPreview.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-400">
                Nenhum item lançado nas abas ainda.
              </p>
            ) : (
              <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {allBatchesPreview.map((group) => {
                  const orig = storeById.get(group.origin_store_id);
                  const dest = storeById.get(group.destination_store_id);
                  const isCurrentOrigin =
                    group.origin_store_id === activeOriginId;

                  return (
                    <li key={`${group.origin_store_id}-${group.destination_store_id}`}>
                      <button
                        type="button"
                        onClick={() => setActiveOriginId(group.origin_store_id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs transition ${
                          isCurrentOrigin
                            ? "border-slate-900 bg-slate-50"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <span>{orig?.sigla ?? "DE"}</span>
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
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={submitting || savingDraft || allLines.length === 0}
                onClick={() => void handlePublishAll()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Enviar para Lojas ({allBatchesPreview.length})
              </button>

              <button
                type="button"
                disabled={savingDraft || submitting || allLines.length === 0}
                onClick={() => void handleSaveUnifiedDraft()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {savingDraft ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {draftId
                  ? "Atualizar Rascunho Completo"
                  : "Salvar Rascunho Completo (todas as lojas)"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function NovaTransferenciaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
        </div>
      }
    >
      <NovaTransferenciaContent />
    </Suspense>
  );
}
