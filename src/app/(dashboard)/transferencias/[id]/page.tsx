"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Loader2,
  Lock,
  Minus,
  PackageCheck,
  Play,
  Plus,
  Printer,
  Receipt,
  Repeat2,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Truck,
  Undo2,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { StatusBadge, StatusStepper } from "@/components/StatusBadge";
import { SubstituteProductModal } from "@/components/SubstituteProductModal";
import {
  CollectTransferModal,
  ConfirmReceiptModal,
} from "@/components/CollectionAndReceiptModals";
import {
  canConfirmReceipt,
  canEditInvoiceNumber,
  canMarkCollected,
  canPrintRomaneio,
  canReturnToEditing,
  canStartSeparation,
  canStoreEditItems,
  formatDateBR,
  formatDateTimeBR,
  formatTransferNumber,
  getEffectiveProduct,
  getStatusTimestampPatch,
  summarizeTransferItems,
} from "@/lib/transfer-utils";
import type {
  Transfer,
  TransferItem,
  TransferItemLog,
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
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [substitutingItemId, setSubstitutingItemId] = useState<string | null>(
    null
  );
  const [showCollectModal, setShowCollectModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  // Seções secundárias recolhidas por padrão para manter foco em totais e produtos
  const [showStoreDetails, setShowStoreDetails] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const buildInitialEdits = useCallback((list: TransferItem[]) => {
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
    return map;
  }, []);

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
        setEdits(buildInitialEdits(list));
      }
      if (logsRes.data) {
        setLogs(logsRes.data as TransferItemLog[]);
      }
    } finally {
      setLoading(false);
    }
  }, [params?.id, buildInitialEdits]);

  useEffect(() => {
    void loadTransfer();
  }, [loadTransfer]);

  const isOriginStore = Boolean(
    !isMaster && profile?.store_id && transfer?.origin_store_id === profile.store_id
  );
  const isDestinationStore = Boolean(
    !isMaster &&
      profile?.store_id &&
      transfer?.destination_store_id === profile.store_id
  );

  const allowStartSeparation = transfer
    ? canStartSeparation(transfer.status, isOriginStore, isMaster)
    : false;
  const canEdit = transfer
    ? canStoreEditItems(transfer.status, isOriginStore, isMaster)
    : false;
  const allowEditInvoice = transfer
    ? canEditInvoiceNumber(transfer.status, isOriginStore, isMaster)
    : false;
  const allowPrint = transfer ? canPrintRomaneio(transfer.status) : false;
  const allowReturnToEdit = transfer
    ? canReturnToEditing(transfer.status, isOriginStore, isMaster)
    : false;
  const allowMarkCollected = transfer
    ? canMarkCollected(transfer.status, isOriginStore, isMaster)
    : false;
  const allowConfirmReceipt = transfer
    ? canConfirmReceipt(transfer.status, isDestinationStore, isMaster)
    : false;

  function updateItemEdit(itemId: string, patch: Partial<EditableItemState>) {
    if (!canEdit) return;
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

  function handleDiscardChanges() {
    if (!transfer) return;
    setEdits(buildInitialEdits(items));
    setPedidoErp(transfer.pedido_erp ?? "");
    setMessage({
      type: "success",
      text: "Alterações não salvas foram canceladas.",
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
    if (!transfer || !canEdit) return false;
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
  }, [transfer, canEdit, pedidoErp, items, edits]);

  async function persistItemChanges(silent = false): Promise<boolean> {
    if (!transfer || !canEdit) return true;
    setSaving(true);
    if (!silent) setMessage(null);

    try {
      const supabase = createClient();
      const logsToInsert: Array<Omit<TransferItemLog, "id" | "created_at">> =
        [];

      for (const original of items) {
        const edit = edits[original.id];
        if (!edit) continue;

        const qtyChanged = edit.qtd_enviada !== original.qtd_enviada;
        const removedChanged = edit.removido !== original.removido;
        const checkedChanged = edit.conferido !== original.conferido;
        const obsChanged =
          edit.observacao_loja.trim() !==
          (original.observacao_loja ?? "").trim();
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
          const masterItemPatch: Record<string, unknown> = {
            qtd_enviada: novaQtd,
            removido: edit.removido || novaQtd === 0,
            conferido: edit.conferido,
            observacao_loja: edit.observacao_loja.trim(),
            alterado_pela_loja: false,
          };

          if (novaQtd >= 1) masterItemPatch.qtd_solicitada = novaQtd;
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
              observacao: `[Master] Trocado para ${edit.substituted_product_codigo} — ${edit.substituted_product_descricao}`,
              changed_by: profile?.id ?? null,
              changed_by_email: profile?.email ?? "",
            });
          } else if (qtyChanged || removedChanged) {
            logsToInsert.push({
              transfer_id: transfer.id,
              transfer_item_id: original.id,
              product_codigo: original.product_codigo,
              product_descricao: original.product_descricao,
              qtd_anterior: original.qtd_enviada,
              qtd_nova: novaQtd,
              acao:
                novaQtd === 0
                  ? "zerou_item"
                  : original.qtd_enviada === 0 && novaQtd > 0
                  ? "restaurou_item"
                  : "alterou_qtd",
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

        // Edição da Loja Origem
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
          logsToInsert.push({
            transfer_id: transfer.id,
            transfer_item_id: original.id,
            product_codigo: original.product_codigo,
            product_descricao: original.product_descricao,
            qtd_anterior: original.qtd_enviada,
            qtd_nova: novaQtd,
            acao: isSubNow ? "substituiu_produto" : "removeu_substituicao",
            observacao: isSubNow
              ? `Substituído por ${edit.substituted_product_codigo} — ${edit.substituted_product_descricao}${
                  edit.observacao_loja.trim()
                    ? ` (${edit.observacao_loja.trim()})`
                    : ""
                }`
              : `Voltou para o produto original ${original.product_codigo}`,
            changed_by: profile?.id ?? null,
            changed_by_email: profile?.email ?? "",
          });
        }

        if (qtyChanged || removedChanged) {
          logsToInsert.push({
            transfer_id: transfer.id,
            transfer_item_id: original.id,
            product_codigo:
              edit.substituted_product_codigo ?? original.product_codigo,
            product_descricao:
              edit.substituted_product_descricao ?? original.product_descricao,
            qtd_anterior: original.qtd_enviada,
            qtd_nova: novaQtd,
            acao:
              novaQtd === 0
                ? "zerou_item"
                : original.qtd_enviada === 0 && novaQtd > 0
                ? "restaurou_item"
                : "alterou_qtd",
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

      const anyStoreChangeRemaining = mergedItems.some(
        (m) => m.alterado_pela_loja
      );

      const { error: trErr } = await supabase
        .from("transfers")
        .update({
          pedido_erp: pedidoErp.trim(),
          has_store_changes: anyStoreChangeRemaining,
        })
        .eq("id", transfer.id);
      if (trErr) throw new Error(trErr.message);

      if (!silent) {
        await loadTransfer();
        setMessage({
          type: "success",
          text: isMaster
            ? "Pedido atualizado pelo Master com sucesso!"
            : "Alterações salvas com sucesso!",
        });
      }
      return true;
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao salvar alterações.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  // Salva apenas o Número da Nota (liberado inclusive em Aguardando coleta!)
  async function handleSaveInvoiceOnly(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!transfer || !allowEditInvoice) return;
    setSavingInvoice(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const cleaned = pedidoErp.trim();
      const { error } = await supabase
        .from("transfers")
        .update({ pedido_erp: cleaned })
        .eq("id", transfer.id);
      if (error) throw new Error(error.message);

      setTransfer((prev) => (prev ? { ...prev, pedido_erp: cleaned } : prev));
      setMessage({
        type: "success",
        text: cleaned
          ? `Número da Nota "${cleaned}" salvo! Ele já sairá destacado no romaneio 80mm.`
          : "Número da Nota limpo.",
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Erro ao salvar o Número da Nota.",
      });
    } finally {
      setSavingInvoice(false);
    }
  }

  // Avança Aguardando separação -> Em separação ("Iniciar separação")
  async function handleStartSeparation() {
    if (!transfer) return;
    setStatusUpdating(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .update({
          status: "em_separacao",
          ...getStatusTimestampPatch("em_separacao"),
        })
        .eq("id", transfer.id);
      if (error) throw new Error(error.message);

      await supabase.from("transfer_item_logs").insert({
        transfer_id: transfer.id,
        transfer_item_id: null,
        product_codigo: "STATUS",
        product_descricao: "Separação iniciada",
        qtd_anterior: 0,
        qtd_nova: 0,
        acao: "status_alterado",
        observacao: "Aguardando separação → Em separação",
        changed_by: profile?.id ?? null,
        changed_by_email: profile?.email ?? "",
      });

      await loadTransfer();
      setMessage({
        type: "success",
        text: "Separação iniciada! Agora você pode conferir, ajustar quantidades ou substituir produtos.",
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Erro ao iniciar a separação.",
      });
    } finally {
      setStatusUpdating(false);
    }
  }

  // Avança Em separação -> Aguardando coleta ("Finalizei a separação")
  async function handleFinishSeparation() {
    if (!transfer) return;
    setStatusUpdating(true);
    setMessage(null);
    try {
      if (hasUnsavedChanges) {
        const ok = await persistItemChanges(true);
        if (!ok) return;
      }

      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .update({
          status: "aguardando_coleta",
          ...getStatusTimestampPatch("aguardando_coleta"),
        })
        .eq("id", transfer.id);
      if (error) throw new Error(error.message);

      await supabase.from("transfer_item_logs").insert({
        transfer_id: transfer.id,
        transfer_item_id: null,
        product_codigo: "STATUS",
        product_descricao: "Separação finalizada",
        qtd_anterior: 0,
        qtd_nova: 0,
        acao: "status_alterado",
        observacao: "Em separação → Aguardando coleta",
        changed_by: profile?.id ?? null,
        changed_by_email: profile?.email ?? "",
      });

      await loadTransfer();
      setMessage({
        type: "success",
        text: "Separação finalizada! Agora você já pode imprimir o romaneio 80mm e sinalizar quando for coletado.",
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Erro ao finalizar a separação.",
      });
    } finally {
      setStatusUpdating(false);
    }
  }

  // Volta Aguardando coleta -> Em separação ("Voltar para edição")
  async function handleReturnToEditing() {
    if (!transfer) return;
    setStatusUpdating(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .update({ status: "em_separacao" })
        .eq("id", transfer.id);
      if (error) throw new Error(error.message);

      await supabase.from("transfer_item_logs").insert({
        transfer_id: transfer.id,
        transfer_item_id: null,
        product_codigo: "STATUS",
        product_descricao: "Reaberto para edição",
        qtd_anterior: 0,
        qtd_nova: 0,
        acao: "status_alterado",
        observacao: "Aguardando coleta → Em separação (voltou para edição)",
        changed_by: profile?.id ?? null,
        changed_by_email: profile?.email ?? "",
      });

      await loadTransfer();
      setMessage({
        type: "success",
        text: "Transferência reaberta para edição. Faça os ajustes e clique em Finalizei a separação.",
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Erro ao voltar para edição.",
      });
    } finally {
      setStatusUpdating(false);
    }
  }

  // Aguardando coleta -> Enviado ("Sinalizar Coletado" com nome de quem retirou)
  async function handleConfirmCollection(collectorName: string) {
    if (!transfer) return;
    setStatusUpdating(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .update({
          status: "enviado",
          collected_by_name: collectorName,
          ...getStatusTimestampPatch("enviado"),
        })
        .eq("id", transfer.id);
      if (error) throw new Error(error.message);

      await supabase.from("transfer_item_logs").insert({
        transfer_id: transfer.id,
        transfer_item_id: null,
        product_codigo: "COLETA",
        product_descricao: `Retirado por ${collectorName}`,
        qtd_anterior: 0,
        qtd_nova: 0,
        acao: "status_alterado",
        observacao: `Aguardando coleta → Enviado (Retirado por: ${collectorName})`,
        changed_by: profile?.id ?? null,
        changed_by_email: profile?.email ?? "",
      });

      setShowCollectModal(false);
      await loadTransfer();
      setMessage({
        type: "success",
        text: `Coleta registrada! Retirado por "${collectorName}" — a loja ${transfer.destination_store?.sigla} já pode visualizar em Receber.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Erro ao registrar a coleta.",
      });
    } finally {
      setStatusUpdating(false);
    }
  }

  // Enviado -> Recebido ("Confirmar Recebimento" pela Loja Destino)
  async function handleConfirmReceipt(receiverName: string, notes: string) {
    if (!transfer) return;
    setStatusUpdating(true);
    setMessage(null);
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
        .eq("id", transfer.id);
      if (error) throw new Error(error.message);

      await supabase.from("transfer_item_logs").insert({
        transfer_id: transfer.id,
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

      setShowReceiptModal(false);
      await loadTransfer();
      setMessage({
        type: "success",
        text: `Recebimento confirmado por "${receiverName}"! Transferência concluída.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Erro ao confirmar o recebimento.",
      });
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handlePublishOldDraft() {
    if (!transfer || !isMaster) return;
    setStatusUpdating(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transfers")
        .update({
          status: "aguardando_separacao",
        })
        .eq("id", transfer.id);
      if (error) throw new Error(error.message);
      await loadTransfer();
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handleDeleteTransfer() {
    if (!transfer || !isMaster) return;
    const confirmed = window.confirm(
      `Excluir definitivamente o romaneio #${formatTransferNumber(
        transfer.numero
      )}?`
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
          Voltar para Home
        </Link>
      </div>
    );
  }

  const backHref = isDestinationStore ? "/receber" : "/";
  const backLabel = isDestinationStore ? "Voltar para Receber" : "Voltar para Home";

  // Itens exibidos: na visão de destino (recebimento), oculta itens que foram zerados na origem para focar só no que chegou na caixa
  const visibleItems = isDestinationStore
    ? items.filter((i) => !i.removido && i.qtd_enviada > 0)
    : items;

  const hasStoreChangesBadge = isMaster
    ? mergedItems.some((m) => m.alterado_pela_loja)
    : summary.hasStoreChanges;

  return (
    <div className="space-y-4 pb-28 lg:space-y-5 lg:pb-8">
      {/* 1. Cabeçalho compacto + Stepper visual */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Link>

            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-sm font-extrabold text-slate-900">
                #{formatTransferNumber(transfer.numero)}
              </span>
              <h1 className="flex items-center gap-2 text-xl font-extrabold text-slate-900 sm:text-2xl">
                <span>{transfer.origin_store?.sigla}</span>
                <ArrowRight className="h-5 w-5 text-slate-400" />
                <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-lg text-white">
                  {transfer.destination_store?.sigla}
                </span>
              </h1>
              <span className="text-xs font-medium text-slate-500">
                • {formatDateBR(transfer.order_date)}
              </span>
            </div>

            <div className="mt-2">
              <StatusBadge
                status={transfer.status}
                hasStoreChanges={hasStoreChangesBadge}
                collectedByName={transfer.collected_by_name}
                receivedByName={transfer.received_by_name}
              />
            </div>
          </div>

          {isMaster && (
            <button
              type="button"
              onClick={() => void handleDeleteTransfer()}
              title="Excluir transferência"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir
            </button>
          )}
        </div>

        {/* Progresso visual das 4 etapas */}
        {transfer.status !== "rascunho" && (
          <div className="mt-4 border-t border-slate-100 pt-3">
            <StatusStepper currentStatus={transfer.status} />
          </div>
        )}

        {/* Barra de Ação Principal da Etapa Atual — alinhamento limpo e sem sobreposição */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
          {/* RASCUNHO ANTIGO */}
          {transfer.status === "rascunho" && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs font-medium text-amber-900 sm:text-sm">
                Este pedido está em rascunho. Envie para a loja visualizar em
                Aguardando separação.
              </p>
              {isMaster && (
                <button
                  type="button"
                  disabled={statusUpdating}
                  onClick={() => void handlePublishOldDraft()}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  <Send className="h-4 w-4" />
                  Enviar para Loja
                </button>
              )}
            </div>
          )}

          {/* ETAPA 1: AGUARDANDO SEPARAÇÃO */}
          {transfer.status === "aguardando_separacao" && (
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="text-xs text-slate-600 sm:text-sm">
                <p className="font-bold text-slate-900">
                  Etapa 1: Aguardando separação
                </p>
                <p className="mt-0.5">
                  Clique em <strong>Iniciar separação</strong> para liberar a
                  conferência dos itens e avisar o Master que você já começou.
                </p>
              </div>

              {allowStartSeparation && (
                <button
                  type="button"
                  disabled={statusUpdating}
                  onClick={() => void handleStartSeparation()}
                  className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-6 text-sm font-extrabold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 md:w-auto"
                >
                  {statusUpdating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                  Iniciar separação
                </button>
              )}
            </div>
          )}

          {/* ETAPA 2: EM SEPARAÇÃO */}
          {transfer.status === "em_separacao" && (
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="text-xs text-slate-600 sm:text-sm">
                <p className="font-bold text-slate-900">
                  Etapa 2: Em separação
                </p>
                <p className="mt-0.5">
                  Ajuste a quantidade confirmada, substitua ou zere o que faltar
                  e finalize quando terminar.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                {hasUnsavedChanges && (
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDiscardChanges}
                      className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Undo2 className="h-4 w-4" />
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void persistItemChanges(false)}
                      className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-600 bg-white px-4 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
                    >
                      {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Salvar progresso
                    </button>
                  </div>
                )}

                {canEdit && (
                  <button
                    type="button"
                    disabled={statusUpdating || saving}
                    onClick={() => void handleFinishSeparation()}
                    className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-600 px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50 sm:w-auto"
                  >
                    {statusUpdating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Finalizei a separação
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ETAPA 3: AGUARDANDO COLETA (edição de itens bloqueada + Número da Nota + Imprimir + Coletado) */}
          {transfer.status === "aguardando_coleta" && (
            <div className="space-y-3">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex items-start gap-2.5 text-xs text-slate-600 sm:text-sm">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div>
                    <p className="font-bold text-slate-900">
                      Etapa 3: Aguardando coleta (itens bloqueados para edição)
                    </p>
                    <p className="mt-0.5">
                      Informe o Número da Nota, imprima o romaneio 80mm e
                      sinalize quando alguém retirar.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                  {allowReturnToEdit && (
                    <button
                      type="button"
                      disabled={statusUpdating}
                      onClick={() => void handleReturnToEditing()}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Undo2 className="h-4 w-4" />
                      Voltar para edição
                    </button>
                  )}

                  {allowPrint && (
                    <Link
                      href={`/transferencias/${transfer.id}/imprimir`}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-4 text-xs font-bold text-white shadow-sm hover:bg-slate-800 sm:text-sm"
                    >
                      <Printer className="h-4 w-4" />
                      Imprimir Romaneio (80mm)
                    </Link>
                  )}

                  {allowMarkCollected && (
                    <button
                      type="button"
                      disabled={statusUpdating}
                      onClick={() => setShowCollectModal(true)}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-4 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-700 sm:text-sm"
                    >
                      <Truck className="h-4 w-4" />
                      Sinalizar Coletado
                    </button>
                  )}
                </div>
              </div>

              {/* Campo liberado para colocar/salvar o Número da Nota nesta etapa */}
              {allowEditInvoice && (
                <form
                  onSubmit={(e) => void handleSaveInvoiceOnly(e)}
                  className="flex flex-col gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:items-center"
                >
                  <label
                    htmlFor="nota-coleta"
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-700 sm:shrink-0"
                  >
                    <Receipt className="h-4 w-4 text-slate-500" />
                    Número da Nota:
                  </label>
                  <input
                    id="nota-coleta"
                    type="text"
                    value={pedidoErp}
                    onChange={(e) => setPedidoErp(e.target.value)}
                    placeholder="Digite o número da nota para sair no romaneio..."
                    className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={savingInvoice}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-900 bg-white px-4 text-xs font-bold text-slate-900 hover:bg-slate-900 hover:text-white disabled:opacity-50"
                  >
                    {savingInvoice ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Salvar Nota
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ETAPA 3: ENVIADO (somente leitura; Loja Destino pode confirmar recebimento) */}
          {transfer.status === "enviado" && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-xs sm:text-sm">
                <Truck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                <div>
                  <p className="font-bold text-slate-900">
                    Mercadoria enviada • Retirado por:{" "}
                    <span className="text-indigo-700">
                      {transfer.collected_by_name || "Não informado"}
                    </span>
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    Coletado em {formatDateTimeBR(transfer.sent_at)}. Aguardando
                    confirmação de recebimento na loja{" "}
                    <strong>{transfer.destination_store?.sigla}</strong>.
                  </p>
                </div>
              </div>

              {allowConfirmReceipt && (
                <button
                  type="button"
                  disabled={statusUpdating}
                  onClick={() => setShowReceiptModal(true)}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98] sm:w-auto"
                >
                  <PackageCheck className="h-5 w-5" />
                  Confirmar Recebimento
                </button>
              )}
            </div>
          )}

          {/* ETAPA 4: RECEBIDO */}
          {transfer.status === "recebido" && (
            <div className="flex items-start gap-2.5 text-xs text-emerald-900 sm:text-sm">
              <PackageCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">
                  Transferência concluída e recebida em{" "}
                  {transfer.destination_store?.sigla}!
                </p>
                <p className="mt-0.5 text-slate-700">
                  <strong>Retirado por:</strong>{" "}
                  {transfer.collected_by_name || "—"} (
                  {formatDateTimeBR(transfer.sent_at)}) •{" "}
                  <strong>Recebido por:</strong>{" "}
                  {transfer.received_by_name || "—"} (
                  {formatDateTimeBR(transfer.received_at)})
                </p>
                {transfer.received_notes && (
                  <p className="mt-1 rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-700">
                    <strong>Observação no recebimento:</strong>{" "}
                    {transfer.received_notes}
                  </p>
                )}
              </div>
            </div>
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

      {/* Observação do Master (se houver, sempre visível perto dos produtos) */}
      {transfer.observacao_master && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 sm:text-sm">
          <strong>Observação do Master:</strong> {transfer.observacao_master}
        </div>
      )}

      {/* 2. PRIMEIRA INFORMAÇÃO DE CONTEÚDO: TOTAIS + PRODUTOS */}
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center">
          <p className="text-[11px] font-semibold text-slate-500">Produtos</p>
          <p className="mt-0.5 text-xl font-extrabold text-slate-900">
            {summary.totalSkusAtivos}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center">
          <p className="text-[11px] font-semibold text-slate-500">
            Qtd. solicitada
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-slate-700">
            {summary.totalUnidadesSolicitadas}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center">
          <p className="text-[11px] font-semibold text-slate-500">
            Qtd. confirmada
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-emerald-700">
            {summary.totalUnidadesEnviadas}
          </p>
        </div>
        <div className="hidden rounded-2xl border border-slate-200 bg-white p-3 text-center sm:block">
          <p className="text-[11px] font-semibold text-slate-500">
            Itens alterados
          </p>
          <p
            className={`mt-0.5 text-xl font-extrabold ${
              summary.totalAlterados > 0 ? "text-orange-600" : "text-slate-400"
            }`}
          >
            {summary.totalAlterados}
          </p>
        </div>
      </div>

      {/* Lista de Produtos */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              {isDestinationStore
                ? `Produtos chegando na sua loja (${visibleItems.length})`
                : `Produtos (${visibleItems.length})`}
            </h2>
            {canEdit && (
              <span className="text-xs font-medium text-slate-500">
                • Conferidos: {summary.totalConferidos}/{items.length}
              </span>
            )}
          </div>

          {!canEdit && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              <Lock className="h-3 w-3" />
              Somente leitura
            </span>
          )}
        </div>

        {/* Cards Mobile */}
        <div className="divide-y divide-slate-100 lg:hidden">
          {visibleItems.map((item) => {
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
                className={`space-y-2.5 p-4 ${
                  isZero
                    ? "bg-red-50/40"
                    : effective.isSubstituted
                    ? "bg-purple-50/40"
                    : isQtyDiff
                    ? "bg-orange-50/40"
                    : edit.conferido && canEdit
                    ? "bg-emerald-50/30"
                    : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {canEdit && (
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
                    )}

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
                        {!isDestinationStore && (
                          <span className="text-xs text-slate-500">
                            Solicitada: <strong>{item.qtd_solicitada}</strong>
                          </span>
                        )}
                        {effective.isSubstituted && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-purple-800">
                            <Repeat2 className="h-3 w-3" />
                            Substituído
                          </span>
                        )}
                        {!isDestinationStore && isQtyDiff && (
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
                          Original: {effective.originalCodigo} —{" "}
                          {effective.originalDescricao}
                        </p>
                      )}

                      {!canEdit && edit.observacao_loja && (
                        <p className="mt-1 text-xs italic text-slate-600">
                          Obs: {edit.observacao_loja}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quando bloqueado (somente leitura), destaca apenas a Qtd. confirmada */}
                  {!canEdit && (
                    <div className="shrink-0 rounded-xl bg-slate-100 px-3 py-1.5 text-center">
                      <p className="text-[10px] font-semibold uppercase text-slate-500">
                        Confirmada
                      </p>
                      <p className="text-lg font-extrabold text-slate-900">
                        {isZero ? 0 : edit.qtd_enviada}
                      </p>
                    </div>
                  )}
                </div>

                {/* Controles táteis — somente quando editável */}
                {canEdit && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pl-9">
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

                    {(isDiff || edit.observacao_loja) && (
                      <div className="pl-9">
                        <input
                          type="text"
                          value={edit.observacao_loja}
                          onChange={(e) =>
                            updateItemEdit(item.id, {
                              observacao_loja: e.target.value,
                            })
                          }
                          placeholder="Motivo da alteração (opcional)..."
                          className="h-10 w-full rounded-xl border border-orange-200 bg-white px-3 text-xs text-slate-800"
                        />
                      </div>
                    )}
                  </>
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
                {canEdit && <th className="w-12 px-4 py-3 text-center">OK</th>}
                <th className="w-24 px-4 py-3">Código</th>
                <th className="px-3 py-3">Produto</th>
                {!isDestinationStore && (
                  <th className="w-36 px-3 py-3 text-center">
                    Quantidade solicitada
                  </th>
                )}
                <th className="w-44 px-3 py-3 text-center">
                  Quantidade confirmada
                </th>
                {canEdit && <th className="w-52 px-3 py-3">Observação</th>}
                {canEdit && (
                  <th className="w-48 px-4 py-3 text-right">Ações</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleItems.map((item) => {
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
                        : edit.conferido && canEdit
                        ? "bg-emerald-50/25"
                        : ""
                    }
                  >
                    {canEdit && (
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            updateItemEdit(item.id, {
                              conferido: !edit.conferido,
                            })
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
                    )}
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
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
                          Original: {effective.originalCodigo} —{" "}
                          {effective.originalDescricao}
                        </p>
                      )}
                      {!canEdit && edit.observacao_loja && (
                        <p className="mt-0.5 text-[11px] italic text-slate-600">
                          Obs: {edit.observacao_loja}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap gap-1">
                        {effective.isSubstituted && (
                          <span className="inline-flex items-center gap-1 rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                            <Repeat2 className="h-3 w-3" />
                            Substituído
                          </span>
                        )}
                        {!isDestinationStore && isQtyDiff && (
                          <span className="inline-flex items-center gap-1 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800">
                            <AlertTriangle className="h-3 w-3" />
                            {isMaster &&
                            (edit.qtd_enviada !== item.qtd_enviada ||
                              edit.removido !== item.removido)
                              ? isZero
                                ? "Removido (não salvo)"
                                : `Ajuste Master (${delta > 0 ? "+" : ""}${delta})`
                              : isZero
                              ? "Zerado"
                              : `Diferença (${delta > 0 ? "+" : ""}${delta})`}
                          </span>
                        )}
                      </div>
                    </td>
                    {!isDestinationStore && (
                      <td className="px-3 py-3 text-center font-bold text-slate-600">
                        {item.qtd_solicitada}
                      </td>
                    )}
                    <td className="px-3 py-3 text-center">
                      {canEdit ? (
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
                      ) : (
                        <span className="inline-flex min-w-10 items-center justify-center rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-extrabold text-slate-900">
                          {isZero ? 0 : edit.qtd_enviada}
                        </span>
                      )}
                    </td>
                    {canEdit && (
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
                    )}
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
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
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. SEÇÕES OPCIONAIS RECOLHÍVEIS (mantêm a tela limpa para as consultoras) */}
      <div className="space-y-3">
        {/* Accordion 1: Dados das Lojas & Pedido ERP */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <button
            type="button"
            onClick={() => setShowStoreDetails((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-50 sm:text-sm"
          >
            <span className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-slate-400" />
              Dados das lojas e Número da Nota
              {pedidoErp && (
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                  Nota: {pedidoErp}
                </span>
              )}
            </span>
            {showStoreDetails ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showStoreDetails && (
            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 p-4 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-3 text-xs">
                <p className="font-bold uppercase text-slate-400">Origem (DE)</p>
                <p className="mt-1 font-extrabold text-slate-900">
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

              <div className="rounded-xl bg-slate-50 p-3 text-xs">
                <p className="font-bold uppercase text-slate-400">
                  Destino (PARA)
                </p>
                <p className="mt-1 font-extrabold text-slate-900">
                  {transfer.destination_store?.sigla} —{" "}
                  {transfer.destination_store?.nome_exibicao}
                </p>
                <p className="mt-1 text-slate-600">
                  BPCS: <strong>{transfer.destination_store?.bpcs}</strong> •
                  CNPJ: {transfer.destination_store?.cnpj}
                </p>
                <p className="mt-0.5 text-slate-500">
                  {transfer.destination_store?.logradouro}
                  {transfer.destination_store?.lucs
                    ? ` • Lucs: ${transfer.destination_store.lucs}`
                    : ""}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 text-xs">
                <label
                  htmlFor="pedido-erp"
                  className="block font-bold uppercase text-slate-400"
                >
                  Número da Nota (sai em destaque no romaneio)
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="pedido-erp"
                    type="text"
                    disabled={!allowEditInvoice}
                    value={pedidoErp}
                    onChange={(e) => setPedidoErp(e.target.value)}
                    placeholder="Ex: 458912"
                    className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  {allowEditInvoice && (
                    <button
                      type="button"
                      disabled={savingInvoice}
                      onClick={() => void handleSaveInvoiceOnly()}
                      className="inline-flex h-10 items-center gap-1 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      Salvar
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Accordion 2: Linha do Tempo e Histórico de Alterações (Opcional) */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-50 sm:text-sm"
          >
            <span className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-400" />
              Linha do tempo e histórico de alterações ({logs.length})
            </span>
            {showHistory ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showHistory && (
            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 p-4 lg:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Datas das etapas
                </div>
                <dl className="space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Enviado pelo Master:</dt>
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
                    <dt className="text-slate-500">Separação finalizada:</dt>
                    <dd className="font-semibold text-slate-800">
                      {formatDateTimeBR(transfer.separated_at)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Coletado / Enviado:</dt>
                    <dd className="font-semibold text-slate-800">
                      {formatDateTimeBR(transfer.sent_at)}
                      {transfer.collected_by_name
                        ? ` (${transfer.collected_by_name})`
                        : ""}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Recebido no destino:</dt>
                    <dd className="font-semibold text-slate-800">
                      {formatDateTimeBR(transfer.received_at)}
                      {transfer.received_by_name
                        ? ` (${transfer.received_by_name})`
                        : ""}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2">
                    <dt className="text-slate-500">Impressões 80mm:</dt>
                    <dd className="font-semibold text-slate-800">
                      {transfer.print_count}x
                    </dd>
                  </div>
                </dl>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <History className="h-3.5 w-3.5 text-slate-400" />
                  Registro de alterações ({logs.length})
                </div>
                {logs.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-400">
                    Nenhuma alteração registrada ainda.
                  </p>
                ) : (
                  <ul className="max-h-56 space-y-2 overflow-y-auto text-xs">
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
          )}
        </div>
      </div>

      {/* Modal de Substituição */}
      {substitutingItemId &&
        (() => {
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

      {/* Modal de Coleta (Nome de quem retirou) */}
      {showCollectModal && (
        <CollectTransferModal
          transferNumber={formatTransferNumber(transfer.numero)}
          originSigla={transfer.origin_store?.sigla ?? "—"}
          destinationSigla={transfer.destination_store?.sigla ?? "—"}
          submitting={statusUpdating}
          onConfirm={(name) => void handleConfirmCollection(name)}
          onClose={() => setShowCollectModal(false)}
        />
      )}

      {/* Modal de Confirmar Recebimento (Loja Destino) */}
      {showReceiptModal && (
        <ConfirmReceiptModal
          transferNumber={formatTransferNumber(transfer.numero)}
          originSigla={transfer.origin_store?.sigla ?? "—"}
          destinationSigla={transfer.destination_store?.sigla ?? "—"}
          defaultReceiverName={profile?.nome ?? ""}
          submitting={statusUpdating}
          onConfirm={(name, notes) => void handleConfirmReceipt(name, notes)}
          onClose={() => setShowReceiptModal(false)}
        />
      )}

      {/* Barra Fixa Mobile — sempre mostra a ação certa da etapa atual */}
      <div className="fixed inset-x-0 bottom-16 z-20 border-t border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:hidden">
        {transfer.status === "aguardando_separacao" && allowStartSeparation && (
          <button
            type="button"
            disabled={statusUpdating}
            onClick={() => void handleStartSeparation()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
          >
            {statusUpdating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            Iniciar separação
          </button>
        )}

        {transfer.status === "em_separacao" && canEdit && (
          <div className="flex items-center gap-2">
            {hasUnsavedChanges && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void persistItemChanges(false)}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-emerald-600 bg-white px-3.5 text-xs font-bold text-emerald-700"
              >
                <Save className="h-4 w-4" />
                Salvar
              </button>
            )}
            <button
              type="button"
              disabled={statusUpdating || saving}
              onClick={() => void handleFinishSeparation()}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
            >
              {statusUpdating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
              Finalizei a separação
            </button>
          </div>
        )}

        {transfer.status === "aguardando_coleta" && (
          <div className="flex items-center gap-2">
            {allowPrint && (
              <Link
                href={`/transferencias/${transfer.id}/imprimir`}
                className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-xs font-bold text-white"
              >
                <Printer className="h-4 w-4" />
                Imprimir 80mm
              </Link>
            )}
            {allowMarkCollected && (
              <button
                type="button"
                onClick={() => setShowCollectModal(true)}
                className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-xs font-extrabold text-white"
              >
                <Truck className="h-4 w-4" />
                Sinalizar Coletado
              </button>
            )}
          </div>
        )}

        {transfer.status === "enviado" && allowConfirmReceipt && (
          <button
            type="button"
            onClick={() => setShowReceiptModal(true)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm"
          >
            <PackageCheck className="h-5 w-5" />
            Confirmar Recebimento
          </button>
        )}
      </div>
    </div>
  );
}
