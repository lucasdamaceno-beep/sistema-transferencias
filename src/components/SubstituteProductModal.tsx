"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Repeat2,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Product, TransferItem } from "@/types/database";

interface SubstituteProductModalProps {
  item: TransferItem;
  currentSubCodigo: string | null;
  currentSubDescricao: string | null;
  currentObservacao: string;
  onConfirm: (
    newCodigo: string,
    newDescricao: string,
    observacao: string
  ) => void;
  onRevert: () => void;
  onClose: () => void;
}

export function SubstituteProductModal({
  item,
  currentSubCodigo,
  currentSubDescricao,
  currentObservacao,
  onConfirm,
  onRevert,
  onClose,
}: SubstituteProductModalProps) {
  const [query, setQuery] = useState(currentSubCodigo ?? "");
  const [selectedCodigo, setSelectedCodigo] = useState(currentSubCodigo ?? "");
  const [selectedDescricao, setSelectedDescricao] = useState(
    currentSubDescricao ?? ""
  );
  const [observacao, setObservacao] = useState(currentObservacao);

  const [lookingUp, setLookingUp] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<
    "idle" | "found" | "not_found"
  >(currentSubCodigo ? "found" : "idle");
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSelectedCodigo("");
      setSelectedDescricao("");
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
          .eq("codigo", q)
          .maybeSingle();

        if (cancelled) return;

        if (exact) {
          setSelectedCodigo(exact.codigo);
          setSelectedDescricao(exact.descricao);
          setLookupStatus("found");
          setSuggestions([]);
          setError(null);
          return;
        }

        const isNumeric = /^\d+$/.test(q);
        const searchQuery = isNumeric
          ? supabase
              .from("products")
              .select("codigo, descricao, emb, ncm")
              .like("codigo", `${q}%`)
              .limit(8)
          : supabase
              .from("products")
              .select("codigo, descricao, emb, ncm")
              .ilike("descricao", `%${q}%`)
              .limit(8);

        const { data: matches } = await searchQuery;
        if (cancelled) return;

        const list = (matches ?? []) as Product[];
        setSuggestions(list);
        setSelectedCodigo("");
        setSelectedDescricao("");
        setLookupStatus(list.length > 0 ? "idle" : "not_found");
      } finally {
        if (!cancelled) setLookingUp(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  function handleSelect(product: Product) {
    setQuery(product.codigo);
    setSelectedCodigo(product.codigo);
    setSelectedDescricao(product.descricao);
    setLookupStatus("found");
    setSuggestions([]);
    setError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!selectedCodigo || !selectedDescricao) {
      setError("Selecione um produto válido do catálogo CSV.");
      return;
    }

    if (selectedCodigo.trim() === item.product_codigo.trim()) {
      setError(
        "Você escolheu o mesmo código pedido pelo Master. Use 'Desfazer Substituição' se quiser manter o original."
      );
      return;
    }

    onConfirm(selectedCodigo.trim(), selectedDescricao.trim(), observacao.trim());
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="substitute-modal-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
              <Repeat2 className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="substitute-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Substituir Produto
              </h2>
              <p className="text-xs text-slate-500">
                O Master continuará vendo o item original e a substituição.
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

        {/* Item Original do Master */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
          <p className="font-bold uppercase tracking-wide text-slate-400">
            Produto pedido pelo Master
          </p>
          <p className="mt-1 font-semibold text-slate-900">
            <span className="mr-1.5 rounded bg-slate-200 px-1.5 py-0.5 font-mono font-bold">
              {item.product_codigo}
            </span>
            {item.product_descricao}
          </p>
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="relative">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Novo produto (digite o código ou parte do nome) *
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                inputMode="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ex: 95801 ou nome do produto..."
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-9 text-sm font-semibold text-slate-900 outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-600/15"
              />
              {lookingUp && (
                <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
              )}
              {!lookingUp && lookupStatus === "found" && (
                <CheckCircle2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
              )}
            </div>

            {suggestions.length > 0 && (
              <div className="mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                {suggestions.map((p) => (
                  <button
                    key={p.codigo}
                    type="button"
                    onClick={() => handleSelect(p)}
                    className="flex w-full items-start gap-2 border-b border-slate-100 px-3 py-2.5 text-left text-xs hover:bg-purple-50 last:border-b-0"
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

          {/* Preview do produto selecionado */}
          {selectedCodigo && selectedDescricao ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
              <p className="font-bold uppercase tracking-wide text-emerald-700">
                Produto substituto selecionado
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                <span className="mr-1.5 rounded bg-emerald-200/80 px-1.5 py-0.5 font-mono font-bold text-emerald-950">
                  {selectedCodigo}
                </span>
                {selectedDescricao}
              </p>
            </div>
          ) : lookupStatus === "not_found" ? (
            <p className="text-xs font-medium text-red-600">
              Nenhum produto encontrado para &ldquo;{query}&rdquo; no catálogo
              CSV.
            </p>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Motivo da substituição (opcional)
            </label>
            <input
              type="text"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex: Embalagem nova / versão equivalente"
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {currentSubCodigo && (
                <button
                  type="button"
                  onClick={onRevert}
                  className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Desfazer Substituição
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!selectedCodigo || !selectedDescricao}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-purple-700 px-5 text-sm font-bold text-white shadow-sm hover:bg-purple-800 disabled:opacity-50 sm:flex-none"
              >
                <Repeat2 className="h-4 w-4" />
                Confirmar
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
