"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Minus,
  Plus,
  Printer,
  Repeat2,
  RotateCcw,
  Save,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { StatusBadge, StatusStepper } from "@/components/StatusBadge";
import { SubstituteProductModal } from "@/components/SubstituteProductModal";
import {
  formatDateBR,
  formatDateTimeBR,
  formatTransferNumber,
  getEffectiveProduct,
  getStatusTimestampPatch,
  STATUS_META,
  summarizeTransferItems,
} from "@/lib/transfer-utils";
import type {
  Transfer,
  TransferItem,
  TransferItemLog,
  TransferStatus,
} from "@/types/database";

interface EditableItemState {
  qtd_enviada: number;
  removido: boolean;
  conferido: boolean;
  observacao_loja: string;
  substituted_product_codigo: string | null;
  substituted_product_descricao: string | null;
}

export default function TransferDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { profile, isMaster } = useAuth();

  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [items, setItems] = useState<TransferItem[]>([]);
  const [logs, setLogs] = useState<TransferItemLog[]>([]);
  const [edits, setEdits] = useState<Record<string, EditableItemState>>({});
  const [pedidoErp, setPedidoErp] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [substitutingItemId, setSubstitutingItemId] = useState<string | null>(
    null
  );
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadTransfer = useCallback(async () => {
    if (!params?.id) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const [transferRes, itemsRes, logsRes] = await Promise.all([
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
        supabase
          .from("transfer_item_logs")
          .select("*")
          .eq("transfer_id", params.id)
          .order("created_at", { ascending: false }),
      ]);

      if (transferRes.data) {
        const t = transferRes.data as Transfer;
        setTransfer(t);
        setPedidoErp(t.pedido_erp ?? "");
      }
      if (itemsRes.data) {
        const list = itemsRes.data as TransferItem[];
        setItems(list);
        const map: Record<string, EditableItemState> = {};
        for (const item of list) {
          map[item.id] = {
            qtd_enviada: item.qtd_enviada,
            removido: item.removido,
            conferido: item.conferido,
            observacao_loja: item.observacao_loja ?? "",
            substituted_product_codigo: item.substituted_product_codigo ?? null,
            substituted_product_descricao:
              item.substituted_product_descricao ?? null,
          };
        }
        setEdits(map);
      }
      if (logsRes.data) {
        setLogs(logsRes.data as TransferItemLog[]);
      }
    } finally {
      setLoading(false);
    }
  }, [params?.id]);

  useEffect(() => {
    void loadTransfer();
  }, [loadTransfer]);

  function updateItemEdit(
    itemId: string,
    patch: Partial<EditableItemState>
  ) {
    setEdits((prev) => {
      const current = prev[itemId];
      if (!current) return prev;
      const next: EditableItemState = { ...current, ...patch };
      if (next.qtd_enviada < 0) next.qtd_enviada = 0;
      if (next.qtd_enviada === 0) {
        next.removido = true;
      } else if (patch.qtd_enviada !== undefined && patch.qtd_enviada > 0) {
        next.removido = false;
      }
      return { ...prev, [itemId]: next };
    });
  }

  const mergedItems: TransferItem[] = useMemo(() => {
    return items.map((item) => {
      const edit = edits[item.id];
      if (!edit) return item;
      const isSub = Boolean(
        edit.substituted_product_codigo &&
          edit.substituted_product_codigo !== item.product_codigo
      );
      const userModifiedLocally =
        edit.qtd_enviada !== item.qtd_enviada ||
        edit.removido !== item.removido ||
        (edit.substituted_product_codigo ?? null) !==
          (item.substituted_product_codigo ?? null);

      if (isMaster) {
        // Quando o Master edita, atualiza o pedido oficial sem marcar "Alterado pela loja"
        return {
          ...item,
          product_codigo:
            userModifiedLocally && isSub && edit.substituted_product_codigo
              ? edit.substituted_product_codigo
              : item.product_codigo,
          product_descricao:
            userModifiedLocally && isSub && edit.substituted_product_descricao
              ? edit.substituted_product_descricao
              : item.product_descricao,
          substituted_product_codigo: userModifiedLocally
            ? null
            : item.substituted_product_codigo,
          substituted_product_descricao: userModifiedLocally
            ? null
            : item.substituted_product_descricao,
          qtd_solicitada:
            userModifiedLocally && !edit.removido && edit.qtd_enviada >= 1
              ? edit.qtd_enviada
              : item.qtd_solicitada,
          qtd_enviada: edit.removido ? 0 : edit.qtd_enviada,
          removido: edit.removido,
          conferido: edit.conferido,
          observacao_loja: edit.observacao_loja,
          alterado_pela_loja: userModifiedLocally
            ? false
            : item.alterado_pela_loja,
        };
      }

      const isChangedByStore =
        edit.removido || isSub || edit.qtd_enviada !== item.qtd_solicitada;
      return {
        ...item,
        qtd_enviada: edit.qtd_enviada,
        removido: edit.removido,
        conferido: edit.conferido,
        observacao_loja: edit.observacao_loja,
        substituted_product_codigo: edit.substituted_product_codigo,
        substituted_product_descricao: edit.substituted_product_descricao,
        alterado_pela_loja: isChangedByStore,
      };
    });
  }, [items, edits, isMaster]);

  const summary = useMemo(
    () => summarizeTransferItems(mergedItems),
    [mergedItems]
  );

  const hasUnsavedChanges = useMemo(() => {
    if (!transfer) return false;
    if ((transfer.pedido_erp ?? "") !== pedidoErp.trim()) return true;
    for (const item of items) {
      const e = edits[item.id];
      if (!e) continue;
      if (
        e.qtd_enviada !== item.qtd_enviada ||
        e.removido !== item.removido ||
        e.conferido !== item.conferido ||
        e.observacao_loja !== (item.observacao_loja ?? "") ||
        (e.substituted_product_codigo ?? null) !==
          (item.substituted_product_codigo ?? null)
      ) {
        return true;
      }
    }
    return false;
  }, [transfer, pedidoErp, items, edits]);

  async function handleSaveChanges() {
    if (!transfer) return;
    setSaving(true);
    setMessage(null);

    try {
      const supabase = createClient();
      const logsToInsert: Array<Omit<TransferItemLog, "id" | "created_at">> = [];

      for (const original of items) {
        const edit = edits[original.id];
        if (!edit) continue;

        const qtyChanged = edit.qtd_enviada !== original.qtd_enviada;
        const removedChanged = edit.removido !== original.removido;
        const checkedChanged = edit.conferido !== original.conferido;
        const obsChanged =
          edit.observacao_loja.trim() !== (original.observacao_loja ?? "").trim();
        const subChanged =
          (edit.substituted_product_codigo ?? null) !==
          (original.substituted_product_codigo ?? null);

        if (
          !qtyChanged &&
          !removedChanged &&
          !checkedChanged &&
          !obsChanged &&
          !subChanged
        ) {
          continue;
        }

        const isSubNow = Boolean(
          edit.substituted_product_codigo &&
            edit.substituted_product_codigo !== original.product_codigo
        );
        const novaQtd = edit.removido ? 0 : edit.qtd_enviada;

        if (isMaster) {
          // Edição do Master atualiza o pedido oficial e NUNCA marca como "Alterado pela loja"
          const masterItemPatch: Record<string, unknown> = {
            qtd_enviada: novaQtd,
            removido: edit.removido || novaQtd === 0,
            conferido: edit.conferido,
            observacao_loja: edit.observacao_loja.trim(),
            alterado_pela_loja: false,
          };

          if (novaQtd >= 1) {
            masterItemPatch.qtd_solicitada = novaQtd;
          }
          if (subChanged && isSubNow && edit.substituted_product_codigo) {
            masterItemPatch.product_codigo = edit.substituted_product_codigo;
            masterItemPatch.product_descricao =
              edit.substituted_product_descricao ?? original.product_descricao;
            masterItemPatch.substituted_product_codigo = null;
            masterItemPatch.substituted_product_descricao = null;
          } else if (subChanged && !isSubNow) {
            masterItemPatch.substituted_product_codigo = null;
            masterItemPatch.substituted_product_descricao = null;
          }

          const { error: itemErr } = await supabase
            .from("transfer_items")
            .update(masterItemPatch)
            .eq("id", original.id);

          if (itemErr) throw new Error(itemErr.message);

          if (subChanged && isSubNow) {
            logsToInsert.push({
              transfer_id: transfer.id,
              transfer_item_id: original.id,
              product_codigo: original.product_codigo,
              product_descricao: original.product_descricao,
              qtd_anterior: original.qtd_enviada,
              qtd_nova: novaQtd,
              acao: "substituiu_produto",
              observacao: `[Master] Trocado para ${edit.substituted_product_codigo} — ${edit.substituted_product_descricao}${
                edit.observacao_loja.trim()
                  ? ` (${edit.observacao_loja.trim()})`
                  : ""
              }`,
              changed_by: profile?.id ?? null,
              changed_by_email: profile?.email ?? "",
            });
          } else if (qtyChanged || removedChanged) {
            const acao =
              novaQtd === 0
                ? "zerou_item"
                : original.qtd_enviada === 0 && novaQtd > 0
                ? "restaurou_item"
                : "alterou_qtd";
            logsToInsert.push({
              transfer_id: transfer.id,
              transfer_item_id: original.id,
              product_codigo: original.product_codigo,
              product_descricao: original.product_descricao,
              qtd_anterior: original.qtd_enviada,
              qtd_nova: novaQtd,
              acao,
              observacao: `[Master]${
                edit.observacao_loja.trim()
                  ? ` ${edit.observacao_loja.trim()}`
                  : " Pedido ajustado pelo Master"
              }`,
              changed_by: profile?.id ?? null,
              changed_by_email: profile?.email ?? "",
            });
          }
          continue;
        }

        // Edição feita pela Loja Origem
        const differsFromMaster =
          edit.removido ||
          isSubNow ||
          edit.qtd_enviada !== original.qtd_solicitada;

        const { error: itemErr } = await supabase
          .from("transfer_items")
          .update({
            qtd_enviada: novaQtd,
            removido: edit.removido || novaQtd === 0,
            conferido: edit.conferido,
            observacao_loja: edit.observacao_loja.trim(),
            substituted_product_codigo: isSubNow
              ? edit.substituted_product_codigo
              : null,
            substituted_product_descricao: isSubNow
              ? edit.substituted_product_descricao
              : null,
            alterado_pela_loja: differsFromMaster,
          })
          .eq("id", original.id);

        if (itemErr) throw new Error(itemErr.message);

        if (subChanged) {
          if (isSubNow) {
            logsToInsert.push({
              transfer_id: transfer.id,
              transfer_item_id: original.id,
              product_codigo: original.product_codigo,
              product_descricao: original.product_descricao,
              qtd_anterior: original.qtd_enviada,
              qtd_nova: novaQtd,
              acao: "substituiu_produto",
              observacao: `Substituído por ${edit.substituted_product_codigo} — ${edit.substituted_product_descricao}${
                edit.observacao_loja.trim()
                  ? ` (${edit.observacao_loja.trim()})`
                  : ""
              }`,
              changed_by: profile?.id ?? null,
              changed_by_email: profile?.email ?? "",
            });
          } else {
            logsToInsert.push({
              transfer_id: transfer.id,
              transfer_item_id: original.id,
              product_codigo: original.product_codigo,
              product_descricao: original.product_descricao,
              qtd_anterior: original.qtd_enviada,
              qtd_nova: novaQtd,
              acao: "removeu_substituicao",
              observacao: `Voltou para o produto original ${original.product_codigo}`,
              changed_by: profile?.id ?? null,
              changed_by_email: profile?.email ?? "",
            });
          }
        }

        if (qtyChanged || removedChanged) {
          const acao =
            novaQtd === 0
              ? "zerou_item"
              : original.qtd_enviada === 0 && novaQtd > 0
              ? "restaurou_item"
              : "alterou_qtd";

          logsToInsert.push({
            transfer_id: transfer.id,
            transfer_item_id: original.id,
            product_codigo:
              edit.substituted_product_codigo ?? original.product_codigo,
            product_descricao:
              edit.substituted_product_descricao ?? original.product_descricao,
            qtd_anterior: original.qtd_enviada,
            qtd_nova: novaQtd,
            acao,
            observacao: edit.observacao_loja.trim(),
            changed_by: profile?.id ?? null,
            changed_by_email: profile?.email ?? "",
          });
        }
      }

      if (logsToInsert.length > 0) {
        const { error: logErr } = await supabase
          .from("transfer_item_logs")
          .insert(logsToInsert);
        if (logErr) throw new Error(logErr.message);
      }

      // Recalcula se ainda existe algum item efetivamente marcado como alterado pela loja
      const anyStoreChangeRemaining = mergedItems.some(
        (m) => m.alterado_pela_loja
      );

      // Se a loja editou/conferiu e o status ainda era "criado", avança automaticamente para "separando"
      const shouldAutoStart = !isMaster && transfer.status === "criado";
      const nextStatus: TransferStatus = shouldAutoStart
        ? "separando"
        : transfer.status;

      const transferPatch: Record<string, unknown> = {
        pedido_erp: pedidoErp.trim(),
        has_store_changes: anyStoreChangeRemaining,
        status: nextStatus,
        ...(shouldAutoStart ? getStatusTimestampPatch("separando") : {}),
      };

      const { error: trErr } = await supabase
        .from("transfers")
        .update(transferPatch)
        .eq("id", transfer.id);

      if (trErr) throw new Error(trErr.message);

      await loadTransfer();
      setMessage({
        type: "success",
        text: isMaster
          ? "Pedido atualizado pelo Master com sucesso!"
          : "Alterações salvas e sincronizadas com o Master!",
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao salvar alterações.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleChangeStatus(nextStatus: TransferStatus) {
    if (!transfer || nextStatus === transfer.status) return;
    setStatusUpdating(true);
    setMessage(null);

    try {
      // Se existem alterações pendentes na tela, salva antes de mudar status
      if (hasUnsavedChanges) {
        await handleSaveChanges();
      }

      const supabase = createClient();
      const { error: err } = await supabase
        .from("transfers")
        .update({
          status: nextStatus,
          ...getStatusTimestampPatch(nextStatus),
        })
        .eq("id", transfer.id);

      if (err) throw new Error(err.message);

      await supabase.from("transfer_item_logs").insert({
        transfer_id: transfer.id,
        transfer_item_id: null,
        product_codigo: "STATUS",
        product_descricao: `Status alterado para ${STATUS_META[nextStatus].label}`,
        qtd_anterior: 0,
        qtd_nova: 0,
        acao: "status_alterado",
        observacao: `${STATUS_META[transfer.status].label} → ${STATUS_META[nextStatus].label}`,
        changed_by: profile?.id ?? null,
        changed_by_email: profile?.email ?? "",
      });

      await loadTransfer();
      setMessage({
        type: "success",
        text: `Status atualizado para "${STATUS_META[nextStatus].label}".`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao atualizar status.",
      });
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handleDeleteTransfer() {
    if (!transfer || !isMaster) return;
    const confirmed = window.confirm(
      `Excluir definitivamente o romaneio #${formatTransferNumber(transfer.numero)}? Esta ação não pode ser desfeita.`
    );
    if (!confirmed) return;

    const supabase = createClient();
    const { error: delErr } = await supabase
      .from("transfers")
      .delete()
      .eq("id", transfer.id);

    if (delErr) {
      setMessage({ type: "error", text: delErr.message });
      return;
    }
    router.push("/");
    router.refresh();
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
        <p className="mt-2 text-sm">Carregando transferência...</p>
      </div>
    );
  }

  if (!transfer) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">
          Transferência não encontrada ou sem permissão de acesso.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao Painel
        </Link>
      </div>
    );
  }

  const nextStatus = STATUS_META[transfer.status].nextStatus;
  const nextActionLabel = STATUS_META[transfer.status].nextActionLabel;

  return (
    <div className="space-y-4 pb-24 lg:space-y-6 lg:pb-6">
      {/* Topo e Voltar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Painel
          </Link>

          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-slate-200 px-2.5 py-1 font-mono text-sm font-extrabold text-slate-900">
              #{formatTransferNumber(transfer.numero)}
            </span>
            <h1 className="flex items-center gap-2 text-xl font-extrabold text-slate-900 sm:text-2xl">
              <span>{transfer.origin_store?.sigla}</span>
              <ArrowRight className="h-5 w-5 text-slate-400" />
              <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-lg text-white">
                {transfer.destination_store?.sigla}
              </span>
            </h1>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge
              status={transfer.status}
              hasStoreChanges={
                isMaster
                  ? mergedItems.some((m) => m.alterado_pela_loja)
                  : summary.hasStoreChanges
              }
            />
            <span className="text-xs font-medium text-slate-500">
              Pedido em {formatDateBR(transfer.order_date)}
            </span>
          </div>
        </div>

        {/* Ações Desktop */}
        <div className="hidden flex-wrap items-center gap-2 sm:flex">
          {hasUnsavedChanges && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveChanges()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Salvar Alterações
            </button>
          )}

          {nextStatus && nextActionLabel && (
            <button
              type="button"
              disabled={statusUpdating}
              onClick={() => void handleChangeStatus(nextStatus)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              {statusUpdating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {nextActionLabel}
            </button>
          )}

          <Link
            href={`/transferencias/${transfer.id}/imprimir`}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Romaneio 80mm
          </Link>

          {isMaster && (
            <button
              type="button"
              onClick={() => void handleDeleteTransfer()}
              title="Excluir transferência"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-red-200 bg-white px-3 text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Feedback */}
      {message && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Stepper de Status */}
      {transfer.status !== "rascunho" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Progresso do Pedido (toque para mudar status)
            </span>
            <span className="text-xs font-semibold text-slate-500">
              Conferidos: {summary.totalConferidos}/{items.length}
            </span>
          </div>
          <StatusStepper
            currentStatus={transfer.status}
            disabled={statusUpdating}
            onSelectStatus={(s) => void handleChangeStatus(s)}
          />
        </div>
      ) : (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <div className="text-sm text-amber-900">
            <strong>Rascunho:</strong> a loja{" "}
            <strong>{transfer.origin_store?.sigla}</strong> ainda não vê esta
            transferência.
          </div>
          {isMaster && (
            <button
              type="button"
              onClick={() => void handleChangeStatus("criado")}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white"
            >
              <Send className="h-4 w-4" />
              Enviar para Loja agora
            </button>
          )}
        </div>
      )}

      {/* Dados de Origem / Destino + Pedido ERP */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
          <p className="font-bold uppercase text-slate-400">Origem (DE)</p>
          <p className="mt-1 text-base font-extrabold text-slate-900">
            {transfer.origin_store?.sigla} —{" "}
            {transfer.origin_store?.nome_exibicao}
          </p>
          <p className="mt-1 text-slate-600">
            BPCS: <strong>{transfer.origin_store?.bpcs}</strong> • CNPJ:{" "}
            {transfer.origin_store?.cnpj}
          </p>
          <p className="mt-0.5 text-slate-500">
            {transfer.origin_store?.logradouro}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
          <p className="font-bold uppercase text-slate-400">Destino (PARA)</p>
          <p className="mt-1 text-base font-extrabold text-slate-900">
            {transfer.destination_store?.sigla} —{" "}
            {transfer.destination_store?.nome_exibicao}
          </p>
          <p className="mt-1 text-slate-600">
            BPCS: <strong>{transfer.destination_store?.bpcs}</strong> • CNPJ:{" "}
            {transfer.destination_store?.cnpj}
          </p>
          <p className="mt-0.5 text-slate-500">
            {transfer.destination_store?.logradouro}
            {transfer.destination_store?.lucs
              ? ` • Lucs: ${transfer.destination_store.lucs}`
              : ""}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
          <label
            htmlFor="pedido-erp"
            className="block font-bold uppercase text-slate-400"
          >
            Nº Pedido ERP (opcional no romaneio)
          </label>
          <input
            id="pedido-erp"
            type="text"
            value={pedidoErp}
            onChange={(e) => setPedidoErp(e.target.value)}
            placeholder="Ex: 458912"
            className="mt-2 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-900"
          />
          {transfer.observacao_master && (
            <p className="mt-2 rounded-lg bg-slate-50 p-2 text-slate-700">
              <strong>Obs. Master:</strong> {transfer.observacao_master}
            </p>
          )}
        </div>
      </div>

      {/* Resumo Numérico */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center">
          <p className="text-[11px] font-semibold text-slate-500">
            SKUs Ativos
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {summary.totalSkusAtivos}
            {summary.totalSkusZerados > 0 && (
              <span className="ml-1 text-xs font-semibold text-orange-600">
                ({summary.totalSkusZerados} zerado
                {summary.totalSkusZerados > 1 ? "s" : ""})
              </span>
            )}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center">
          <p className="text-[11px] font-semibold text-slate-500">
            Pedido Master
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-700">
            {summary.totalUnidadesSolicitadas} un.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center">
          <p className="text-[11px] font-semibold text-slate-500">
            Qtd. Confirmada
          </p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700">
            {summary.totalUnidadesEnviadas} un.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center">
          <p className="text-[11px] font-semibold text-slate-500">
            Itens Alterados
          </p>
          <p
            className={`mt-1 text-xl font-extrabold ${
              summary.totalAlterados > 0
                ? "text-orange-600"
                : "text-slate-400"
            }`}
          >
            {summary.totalAlterados}
          </p>
        </div>
      </div>

      {/* Itens — Cards Mobile-first + Tabela Desktop */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            Itens para Separação ({items.length})
          </h2>
          {hasUnsavedChanges && (
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                Alterações não salvas
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveChanges()}
                className="hidden h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 sm:inline-flex"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Salvar agora
              </button>
            </div>
          )}
        </div>

        {/* Cards Mobile */}
        <div className="divide-y divide-slate-100 lg:hidden">
          {items.map((item) => {
            const edit = edits[item.id] ?? {
              qtd_enviada: item.qtd_enviada,
              removido: item.removido,
              conferido: item.conferido,
              observacao_loja: item.observacao_loja ?? "",
              substituted_product_codigo:
                item.substituted_product_codigo ?? null,
              substituted_product_descricao:
                item.substituted_product_descricao ?? null,
            };
            const effective = getEffectiveProduct({
              product_codigo: item.product_codigo,
              product_descricao: item.product_descricao,
              substituted_product_codigo: edit.substituted_product_codigo,
              substituted_product_descricao: edit.substituted_product_descricao,
            });
            const isZero = edit.removido || edit.qtd_enviada === 0;
            const isQtyDiff =
              isZero || edit.qtd_enviada !== item.qtd_solicitada;
            const isDiff = isQtyDiff || effective.isSubstituted;
            const delta = (isZero ? 0 : edit.qtd_enviada) - item.qtd_solicitada;

            return (
              <div
                key={item.id}
                className={`space-y-3 p-4 ${
                  isZero
                    ? "bg-red-50/40"
                    : effective.isSubstituted
                    ? "bg-purple-50/40"
                    : isQtyDiff
                    ? "bg-orange-50/40"
                    : edit.conferido
                    ? "bg-emerald-50/30"
                    : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      updateItemEdit(item.id, { conferido: !edit.conferido })
                    }
                    aria-label="Marcar como conferido"
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                      edit.conferido
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-300 bg-white text-transparent"
                    }`}
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-xs font-bold ${
                          effective.isSubstituted
                            ? "bg-purple-100 text-purple-900"
                            : "bg-slate-100 text-slate-900"
                        }`}
                      >
                        {effective.codigo}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        Master pediu: <strong>{item.qtd_solicitada}</strong>
                      </span>
                      {effective.isSubstituted && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-purple-800">
                          <Repeat2 className="h-3 w-3" />
                          Substituído
                        </span>
                      )}
                      {isQtyDiff && (
                        <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">
                          {isZero
                            ? "ZERADO"
                            : `${delta > 0 ? "+" : ""}${delta}`}
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1 text-sm font-semibold ${
                        isZero
                          ? "text-slate-400 line-through"
                          : "text-slate-900"
                      }`}
                    >
                      {effective.descricao}
                    </p>
                    {effective.isSubstituted && (
                      <p className="mt-0.5 text-[11px] text-slate-500 line-through">
                        Original Master: {effective.originalCodigo} —{" "}
                        {effective.originalDescricao}
                      </p>
                    )}
                  </div>
                </div>

                {/* Controles táteis grandes para celular */}
                <div className="flex flex-wrap items-center justify-between gap-2 pl-10">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateItemEdit(item.id, {
                          qtd_enviada: Math.max(0, edit.qtd_enviada - 1),
                        })
                      }
                      aria-label="Diminuir quantidade"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 active:bg-slate-100"
                    >
                      <Minus className="h-4 w-4" />
                    </button>

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={isZero ? 0 : edit.qtd_enviada}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value || "0", 10);
                        updateItemEdit(item.id, {
                          qtd_enviada: Number.isNaN(val) ? 0 : Math.max(0, val),
                        });
                      }}
                      className="h-11 w-16 rounded-xl border border-slate-300 bg-white text-center text-base font-extrabold text-slate-900"
                    />

                    <button
                      type="button"
                      onClick={() =>
                        updateItemEdit(item.id, {
                          qtd_enviada: edit.qtd_enviada + 1,
                          removido: false,
                        })
                      }
                      aria-label="Aumentar quantidade"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 active:bg-slate-100"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSubstitutingItemId(item.id)}
                      className="inline-flex h-11 items-center gap-1 rounded-xl border border-purple-200 bg-white px-3 text-xs font-semibold text-purple-700 active:bg-purple-50"
                    >
                      <Repeat2 className="h-3.5 w-3.5" />
                      {effective.isSubstituted ? "Trocar" : "Substituir"}
                    </button>

                    {isZero ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateItemEdit(item.id, {
                            qtd_enviada: item.qtd_solicitada,
                            removido: false,
                          })
                        }
                        className="inline-flex h-11 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restaurar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          updateItemEdit(item.id, {
                            qtd_enviada: 0,
                            removido: true,
                          })
                        }
                        className="inline-flex h-11 items-center gap-1 rounded-xl border border-red-200 bg-white px-3 text-xs font-semibold text-red-600"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Zerar
                      </button>
                    )}
                  </div>
                </div>

                {/* Observação opcional quando alterado */}
                {(isDiff || edit.observacao_loja) && (
                  <div className="pl-10">
                    <input
                      type="text"
                      value={edit.observacao_loja}
                      onChange={(e) =>
                        updateItemEdit(item.id, {
                          observacao_loja: e.target.value,
                        })
                      }
                      placeholder="Motivo da alteração (ex: falta no estoque, avaria)..."
                      className="h-10 w-full rounded-xl border border-orange-200 bg-white px-3 text-xs text-slate-800"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Tabela Desktop */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <th className="w-12 px-4 py-3 text-center">OK</th>
                <th className="w-24 px-3 py-3">Código</th>
                <th className="px-3 py-3">Produto</th>
                <th className="w-28 px-3 py-3 text-center">Pedido Master</th>
                <th className="w-40 px-3 py-3 text-center">Qtd. Enviada</th>
                <th className="w-52 px-3 py-3">Observação Loja</th>
                <th className="w-48 px-3 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const edit = edits[item.id] ?? {
                  qtd_enviada: item.qtd_enviada,
                  removido: item.removido,
                  conferido: item.conferido,
                  observacao_loja: item.observacao_loja ?? "",
                  substituted_product_codigo:
                    item.substituted_product_codigo ?? null,
                  substituted_product_descricao:
                    item.substituted_product_descricao ?? null,
                };
                const effective = getEffectiveProduct({
                  product_codigo: item.product_codigo,
                  product_descricao: item.product_descricao,
                  substituted_product_codigo: edit.substituted_product_codigo,
                  substituted_product_descricao:
                    edit.substituted_product_descricao,
                });
                const isZero = edit.removido || edit.qtd_enviada === 0;
                const isQtyDiff =
                  isZero || edit.qtd_enviada !== item.qtd_solicitada;
                const delta =
                  (isZero ? 0 : edit.qtd_enviada) - item.qtd_solicitada;

                return (
                  <tr
                    key={item.id}
                    className={
                      isZero
                        ? "bg-red-50/40"
                        : effective.isSubstituted
                        ? "bg-purple-50/40"
                        : isQtyDiff
                        ? "bg-orange-50/40"
                        : edit.conferido
                        ? "bg-emerald-50/25"
                        : ""
                    }
                  >
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          updateItemEdit(item.id, { conferido: !edit.conferido })
                        }
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-md border-2 transition ${
                          edit.conferido
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-300 bg-white text-transparent"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </button>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs font-bold text-slate-900">
                      <span
                        className={
                          effective.isSubstituted
                            ? "rounded bg-purple-100 px-1.5 py-0.5 text-purple-900"
                            : ""
                        }
                      >
                        {effective.codigo}
                      </span>
                      {effective.isSubstituted && (
                        <p className="mt-0.5 text-[10px] font-normal text-slate-400 line-through">
                          {effective.originalCodigo}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <p
                        className={`text-xs font-semibold ${
                          isZero
                            ? "text-slate-400 line-through"
                            : "text-slate-900"
                        }`}
                      >
                        {effective.descricao}
                      </p>
                      {effective.isSubstituted && (
                        <p className="mt-0.5 text-[11px] text-slate-500 line-through">
                          Original Master: {effective.originalCodigo} —{" "}
                          {effective.originalDescricao}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap gap-1">
                        {effective.isSubstituted && (
                          <span className="inline-flex items-center gap-1 rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                            <Repeat2 className="h-3 w-3" />
                            {isMaster &&
                            (edit.substituted_product_codigo ?? null) !==
                              (item.substituted_product_codigo ?? null)
                              ? "Substituição Master (não salva)"
                              : "Substituído pela loja"}
                          </span>
                        )}
                        {isQtyDiff && (
                          <span className="inline-flex items-center gap-1 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800">
                            <AlertTriangle className="h-3 w-3" />
                            {isMaster &&
                            (edit.qtd_enviada !== item.qtd_enviada ||
                              edit.removido !== item.removido)
                              ? isZero
                                ? "Removido pelo Master (não salvo)"
                                : `Ajuste Master (${delta > 0 ? "+" : ""}${delta})`
                              : isZero
                              ? "Zerado pela loja"
                              : `Alterado (${delta > 0 ? "+" : ""}${delta})`}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center font-bold text-slate-600">
                      {item.qtd_solicitada}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateItemEdit(item.id, {
                              qtd_enviada: Math.max(0, edit.qtd_enviada - 1),
                            })
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-50"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={isZero ? 0 : edit.qtd_enviada}
                          onChange={(e) => {
                            const val = Number.parseInt(
                              e.target.value || "0",
                              10
                            );
                            updateItemEdit(item.id, {
                              qtd_enviada: Number.isNaN(val)
                                ? 0
                                : Math.max(0, val),
                            });
                          }}
                          className="h-8 w-14 rounded-lg border border-slate-300 bg-white text-center text-sm font-bold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateItemEdit(item.id, {
                              qtd_enviada: edit.qtd_enviada + 1,
                              removido: false,
                            })
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="text"
                        value={edit.observacao_loja}
                        onChange={(e) =>
                          updateItemEdit(item.id, {
                            observacao_loja: e.target.value,
                          })
                        }
                        placeholder="Motivo opcional..."
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                      />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSubstitutingItemId(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-white px-2 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-50"
                        >
                          <Repeat2 className="h-3 w-3" />
                          Substituir
                        </button>

                        {isZero ? (
                          <button
                            type="button"
                            onClick={() =>
                              updateItemEdit(item.id, {
                                qtd_enviada: item.qtd_solicitada,
                                removido: false,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restaurar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              updateItemEdit(item.id, {
                                qtd_enviada: 0,
                                removido: true,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            <XCircle className="h-3 w-3" />
                            Zerar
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
      </div>

      {/* Histórico de Status e Alterações da Loja (Auditoria) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">
              Linha do Tempo de Status
            </h3>
          </div>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Criado em:</dt>
              <dd className="font-semibold text-slate-800">
                {formatDateTimeBR(transfer.created_at)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Iniciou separação:</dt>
              <dd className="font-semibold text-slate-800">
                {formatDateTimeBR(transfer.started_separating_at)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Marcado como Separado:</dt>
              <dd className="font-semibold text-slate-800">
                {formatDateTimeBR(transfer.separated_at)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Marcado como Enviado:</dt>
              <dd className="font-semibold text-slate-800">
                {formatDateTimeBR(transfer.sent_at)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2">
              <dt className="text-slate-500">Impressões do romaneio:</dt>
              <dd className="font-semibold text-slate-800">
                {transfer.print_count}x{" "}
                {transfer.last_printed_at
                  ? `(última: ${formatDateTimeBR(transfer.last_printed_at)})`
                  : ""}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">
              Histórico de Alterações ({logs.length})
            </h3>
          </div>
          {logs.length === 0 ? (
            <p className="mt-3 text-xs text-slate-400">
              Nenhuma alteração registrada pela loja até o momento.
            </p>
          ) : (
            <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto text-xs">
              {logs.map((log) => (
                <li
                  key={log.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">
                      {log.product_codigo}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatDateTimeBR(log.created_at)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-700">
                    {log.acao === "status_alterado" ||
                    log.acao === "substituiu_produto" ||
                    log.acao === "removeu_substituicao" ? (
                      <strong>{log.observacao}</strong>
                    ) : (
                      <>
                        {log.product_descricao}:{" "}
                        <strong>
                          {log.qtd_anterior} → {log.qtd_nova}
                        </strong>
                        {log.observacao ? ` (${log.observacao})` : ""}
                      </>
                    )}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    por {log.changed_by_email || "usuário"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Modal de Substituição de Produto */}
      {substitutingItemId && (() => {
        const targetItem = items.find((i) => i.id === substitutingItemId);
        const targetEdit = edits[substitutingItemId];
        if (!targetItem || !targetEdit) return null;
        return (
          <SubstituteProductModal
            item={targetItem}
            currentSubCodigo={targetEdit.substituted_product_codigo}
            currentSubDescricao={targetEdit.substituted_product_descricao}
            currentObservacao={targetEdit.observacao_loja}
            onConfirm={(newCodigo, newDescricao, obs) => {
              updateItemEdit(targetItem.id, {
                substituted_product_codigo: newCodigo,
                substituted_product_descricao: newDescricao,
                observacao_loja: obs,
                removido: false,
                qtd_enviada:
                  targetEdit.qtd_enviada > 0
                    ? targetEdit.qtd_enviada
                    : targetItem.qtd_solicitada,
              });
              setSubstitutingItemId(null);
            }}
            onRevert={() => {
              updateItemEdit(targetItem.id, {
                substituted_product_codigo: null,
                substituted_product_descricao: null,
              });
              setSubstitutingItemId(null);
            }}
            onClose={() => setSubstitutingItemId(null)}
          />
        );
      })()}

      {/* Barra Fixa de Ações Mobile */}
      <div className="fixed inset-x-0 bottom-16 z-20 border-t border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:hidden">
        <div className="flex items-center gap-2">
          {hasUnsavedChanges ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveChanges()}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Salvar Alterações
            </button>
          ) : nextStatus && nextActionLabel ? (
            <button
              type="button"
              disabled={statusUpdating}
              onClick={() => void handleChangeStatus(nextStatus)}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-bold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
            >
              {statusUpdating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {nextActionLabel}
            </button>
          ) : null}

          <Link
            href={`/transferencias/${transfer.id}/imprimir`}
            className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 active:scale-[0.98]"
          >
            <Printer className="h-4 w-4" />
            80mm
          </Link>
        </div>
      </div>
    </div>
  );
}
