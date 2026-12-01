"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  Copy,
  Edit3,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Store as StoreIcon,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import type { Store, StoreTipo } from "@/types/database";

const EMPTY_FORM = {
  id: "",
  sigla: "",
  nome_exibicao: "",
  tipo: "loja" as StoreTipo,
  bpcs: "",
  razao_social: "",
  cnpj: "",
  ie: "",
  logradouro: "",
  telefone: "",
  lucs: "",
};

export default function LojasPage() {
  const { stores, isMaster, refreshStores } = useAuth();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function copyValue(key: string, value: string) {
    void navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  function openNew() {
    setForm(EMPTY_FORM);
    setError(null);
    setEditing(true);
  }

  function openEdit(store: Store) {
    setForm({
      id: store.id,
      sigla: store.sigla,
      nome_exibicao: store.nome_exibicao,
      tipo: store.tipo,
      bpcs: store.bpcs,
      razao_social: store.razao_social,
      cnpj: store.cnpj,
      ie: store.ie,
      logradouro: store.logradouro,
      telefone: store.telefone ?? "",
      lucs: store.lucs ?? "",
    });
    setError(null);
    setEditing(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const supabase = createClient();
      const payload = {
        sigla: form.sigla.trim().toUpperCase(),
        nome_exibicao: form.nome_exibicao.trim(),
        tipo: form.tipo,
        bpcs: form.bpcs.trim(),
        razao_social: form.razao_social.trim(),
        cnpj: form.cnpj.trim(),
        ie: form.ie.trim(),
        logradouro: form.logradouro.trim(),
        telefone: form.telefone.trim(),
        lucs: form.lucs.trim(),
      };

      const { error: err } = form.id
        ? await supabase.from("stores").update(payload).eq("id", form.id)
        : await supabase.from("stores").insert(payload);

      if (err) throw new Error(err.message);

      await refreshStores();
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar unidade.");
    } finally {
      setSaving(false);
    }
  }

  if (!isMaster) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Apenas o usuário <strong>Master</strong> pode gerenciar Lojas e ERs.{" "}
        <Link href="/" className="font-semibold underline">
          Voltar ao painel
        </Link>
      </div>
    );
  }

  const lojas = stores.filter((s) => s.tipo === "loja");
  const ers = stores.filter((s) => s.tipo === "er");

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Lojas &amp; ERs ({stores.length})
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Dados fiscais, BPCS, endereços e siglas usados nas transferências e
            no romaneio térmico.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Nova Unidade
        </button>
      </div>

      {/* Modal/Drawer de Criação/Edição */}
      {editing && (
        <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-md">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {form.id ? `Editar ${form.sigla}` : "Cadastrar Nova Loja / ER"}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <form
            onSubmit={handleSave}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Sigla *
              </label>
              <input
                required
                value={form.sigla}
                onChange={(e) => setForm({ ...form, sigla: e.target.value })}
                placeholder="Ex: ITA ou ER ITA"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-bold uppercase"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Nome de Exibição *
              </label>
              <input
                required
                value={form.nome_exibicao}
                onChange={(e) =>
                  setForm({ ...form, nome_exibicao: e.target.value })
                }
                placeholder="Ex: PAB COFESA"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Tipo *
              </label>
              <select
                value={form.tipo}
                onChange={(e) =>
                  setForm({ ...form, tipo: e.target.value as StoreTipo })
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="loja">Loja</option>
                <option value="er">ER (Espaço do Revendedor)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                BPCS *
              </label>
              <input
                required
                value={form.bpcs}
                onChange={(e) => setForm({ ...form, bpcs: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                CNPJ *
              </label>
              <input
                required
                value={form.cnpj}
                onChange={(e) => setForm({ ...form, cnpj: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                IE *
              </label>
              <input
                required
                value={form.ie}
                onChange={(e) => setForm({ ...form, ie: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Razão Social *
              </label>
              <input
                required
                value={form.razao_social}
                onChange={(e) =>
                  setForm({ ...form, razao_social: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Telefone
              </label>
              <input
                value={form.telefone}
                onChange={(e) => setForm({ ...form, telefone: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Logradouro completo *
              </label>
              <input
                required
                value={form.logradouro}
                onChange={(e) =>
                  setForm({ ...form, logradouro: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Lucs (opcional)
              </label>
              <input
                value={form.lucs}
                onChange={(e) => setForm({ ...form, lucs: e.target.value })}
                placeholder="Ex: 57/58"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 sm:col-span-3">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Seção Lojas */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <StoreIcon className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
            Lojas — Korinthos ({lojas.length})
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lojas.map((s) => (
            <StoreCard
              key={s.id}
              store={s}
              copiedKey={copiedKey}
              onCopy={copyValue}
              onEdit={() => openEdit(s)}
            />
          ))}
        </div>
      </section>

      {/* Seção ERs */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
            ERs (Espaços do Revendedor) — Paris ({ers.length})
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ers.map((s) => (
            <StoreCard
              key={s.id}
              store={s}
              copiedKey={copiedKey}
              onCopy={copyValue}
              onEdit={() => openEdit(s)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function StoreCard({
  store,
  copiedKey,
  onCopy,
  onEdit,
}: {
  store: Store;
  copiedKey: string | null;
  onCopy: (key: string, value: string) => void;
  onEdit: () => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-sm font-extrabold text-white">
              {store.sigla}
            </span>
            <span className="font-mono text-xs font-bold text-slate-500">
              BPCS {store.bpcs}
            </span>
          </div>
          <p className="mt-1 text-xs font-bold text-slate-800">
            {store.nome_exibicao}
          </p>
        </div>

        <button
          type="button"
          onClick={onEdit}
          title="Editar unidade"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
        >
          <Edit3 className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-[11px] font-medium text-slate-500">
        {store.razao_social}
      </p>

      <div className="mt-2.5 space-y-1 text-xs text-slate-700">
        <div className="flex items-center justify-between gap-2">
          <span>
            <strong>CNPJ:</strong> {store.cnpj}
          </span>
          <button
            type="button"
            onClick={() => onCopy(`${store.id}-cnpj`, store.cnpj)}
            className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-200"
          >
            {copiedKey === `${store.id}-cnpj` ? (
              <Check className="h-3 w-3 text-emerald-600" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            Copiar
          </button>
        </div>
        <p>
          <strong>IE:</strong> {store.ie}
          {store.lucs ? ` • Lucs: ${store.lucs}` : ""}
        </p>
      </div>

      <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
        <p className="flex items-start gap-1.5">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{store.logradouro}</span>
        </p>
        {store.telefone && (
          <p className="flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{store.telefone}</span>
          </p>
        )}
      </div>
    </div>
  );
}
