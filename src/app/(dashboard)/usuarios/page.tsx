"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Shield,
  Store as StoreIcon,
  UserPlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import type { Profile, UserRole } from "@/types/database";

export default function UsuariosPage() {
  const { stores, isMaster } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  // Form criação
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [role, setRole] = useState<UserRole>("loja");
  const [storeId, setStoreId] = useState("");
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("profiles")
        .select("*, store:stores(*)")
        .order("role")
        .order("email");
      if (data) setProfiles(data as Profile[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          nome,
          role,
          store_id: role === "loja" ? storeId : null,
        }),
      });

      const data = (await res.json()) as { error?: string; ok?: boolean };
      if (!res.ok) {
        throw new Error(data.error ?? "Erro ao criar usuário.");
      }

      setFeedback({
        type: "success",
        text: `Usuário ${email} criado com sucesso! Já pode fazer login.`,
      });
      setEmail("");
      setPassword("");
      setNome("");
      setStoreId("");
      await loadProfiles();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao criar usuário.",
      });
    } finally {
      setCreating(false);
    }
  }

  if (!isMaster) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Apenas o usuário <strong>Master</strong> pode gerenciar usuários.{" "}
        <Link href="/" className="font-semibold underline">
          Voltar ao painel
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Usuários &amp; Acessos por Loja
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          Cada loja/ER recebe seu próprio login e visualiza apenas as
          transferências em que ela é a origem.
        </p>
      </div>

      {/* Formulário de Novo Usuário */}
      <form
        onSubmit={handleCreateUser}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="mb-4 flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-slate-800" />
          <h2 className="text-sm font-bold text-slate-900">
            Criar Novo Login (Loja / ER ou Master)
          </h2>
        </div>

        {feedback && (
          <div
            className={`mb-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Nome / Identificação *
            </label>
            <input
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Equipe Loja ITA"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              E-mail de Login *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Ex: ita@korinthos.com.br"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Senha inicial (mín. 6 caracteres) *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Perfil de Acesso
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
            >
              <option value="loja">Usuário de Loja / ER</option>
              <option value="master">Usuário Master</option>
            </select>
          </div>

          {role === "loja" && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Loja / ER Vinculada *
              </label>
              <select
                required
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Selecione a unidade...</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sigla} — {s.nome_exibicao} (BPCS {s.bpcs})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              Criar Acesso
            </button>
          </div>
        </div>
      </form>

      {/* Lista de Usuários */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            Usuários Cadastrados ({profiles.length})
          </h2>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {profiles.map((p) => (
              <li
                key={p.id}
                className="flex flex-col justify-between gap-2 px-4 py-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {p.nome || p.email}
                  </p>
                  <p className="text-xs text-slate-500">{p.email}</p>
                </div>
                <div>
                  {p.role === "master" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white">
                      <Shield className="h-3.5 w-3.5" />
                      MASTER
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-800">
                      <StoreIcon className="h-3.5 w-3.5" />
                      {p.store?.sigla ?? "Sem loja vinculada"}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
