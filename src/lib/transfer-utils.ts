import type {
  Transfer,
  TransferItem,
  TransferStatus,
  UnifiedDraftItem,
} from "@/types/database";

export interface DraftLineItem {
  tempId: string;
  product_codigo: string;
  product_descricao: string;
  qtd_solicitada: number;
  destination_store_id: string;
  origin_store_id?: string;
}

export interface GroupedDestinationBatch {
  destination_store_id: string;
  items: DraftLineItem[];
  totalSkus: number;
  totalUnits: number;
}

export interface GroupedOriginDestinationBatch {
  origin_store_id: string;
  destination_store_id: string;
  items: UnifiedDraftItem[];
  totalSkus: number;
  totalUnits: number;
}

export interface TransferSummary {
  totalSkusAtivos: number;
  totalSkusZerados: number;
  totalUnidadesSolicitadas: number;
  totalUnidadesEnviadas: number;
  totalConferidos: number;
  totalAlterados: number;
  totalSubstituidos: number;
  hasStoreChanges: boolean;
}

export interface MasterProgressMetrics {
  total: number;
  aguardandoSeparacao: number;
  emSeparacao: number;
  aguardandoColeta: number;
  enviado: number;
  recebido: number;
  alteradasPelaLoja: number;
  totalUnidadesConfirmadas: number;
  percentualConcluido: number;
  percentualExpedido: number;
  porLojaOrigem: Array<{
    storeId: string;
    sigla: string;
    total: number;
    aguardandoSeparacao: number;
    emSeparacao: number;
    aguardandoColeta: number;
    enviado: number;
    recebido: number;
    alteradas: number;
  }>;
}

export const STORE_DISPLAY_ORDER = [
  "ITA",
  "SHO",
  "IVA",
  "COB",
  "IRE",
  "PAB",
  "MAX",
  "API",
  "ANG",
  "ER ITA",
  "ER IVA",
  "ER COB",
] as const;

export type StoreColorGroupKey = "grupo1" | "grupo2" | "grupo3" | "er";

export interface StoreColorStyle {
  group: StoreColorGroupKey;
  groupLabel: string;
  dotClass: string;
  idleClass: string;
  hasItemsClass: string;
  selectedClass: string;
  badgeIdleClass: string;
}

const STORE_COLOR_STYLES: Record<StoreColorGroupKey, StoreColorStyle> = {
  grupo1: {
    group: "grupo1",
    groupLabel: "ITA · SHO · IVA",
    dotClass: "bg-sky-500",
    idleClass:
      "border-sky-300 bg-sky-50 text-sky-900 hover:border-sky-500 hover:bg-sky-100",
    hasItemsClass:
      "border-sky-500 bg-sky-100 text-sky-950 ring-1 ring-sky-400",
    selectedClass:
      "border-sky-700 bg-sky-700 text-white shadow-sm ring-2 ring-sky-700/25",
    badgeIdleClass: "bg-sky-600 text-white",
  },
  grupo2: {
    group: "grupo2",
    groupLabel: "COB · IRE · PAB",
    dotClass: "bg-emerald-500",
    idleClass:
      "border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-500 hover:bg-emerald-100",
    hasItemsClass:
      "border-emerald-500 bg-emerald-100 text-emerald-950 ring-1 ring-emerald-400",
    selectedClass:
      "border-emerald-700 bg-emerald-700 text-white shadow-sm ring-2 ring-emerald-700/25",
    badgeIdleClass: "bg-emerald-600 text-white",
  },
  grupo3: {
    group: "grupo3",
    groupLabel: "MAX · API · ANG",
    dotClass: "bg-amber-500",
    idleClass:
      "border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500 hover:bg-amber-100",
    hasItemsClass:
      "border-amber-500 bg-amber-100 text-amber-950 ring-1 ring-amber-400",
    selectedClass:
      "border-amber-600 bg-amber-600 text-white shadow-sm ring-2 ring-amber-600/25",
    badgeIdleClass: "bg-amber-600 text-white",
  },
  er: {
    group: "er",
    groupLabel: "ER ITA · ER IVA · ER COB",
    dotClass: "bg-violet-500",
    idleClass:
      "border-violet-300 bg-violet-50 text-violet-900 hover:border-violet-500 hover:bg-violet-100",
    hasItemsClass:
      "border-violet-500 bg-violet-100 text-violet-950 ring-1 ring-violet-400",
    selectedClass:
      "border-violet-700 bg-violet-700 text-white shadow-sm ring-2 ring-violet-700/25",
    badgeIdleClass: "bg-violet-600 text-white",
  },
};

export const STORE_COLOR_LEGEND: StoreColorStyle[] = [
  STORE_COLOR_STYLES.grupo1,
  STORE_COLOR_STYLES.grupo2,
  STORE_COLOR_STYLES.grupo3,
  STORE_COLOR_STYLES.er,
];

export function getStoreColorStyle(sigla: string): StoreColorStyle {
  const s = sigla.trim().toUpperCase();
  if (s === "ITA" || s === "SHO" || s === "IVA") {
    return STORE_COLOR_STYLES.grupo1;
  }
  if (s === "COB" || s === "IRE" || s === "PAB") {
    return STORE_COLOR_STYLES.grupo2;
  }
  if (s === "MAX" || s === "API" || s === "ANG") {
    return STORE_COLOR_STYLES.grupo3;
  }
  return STORE_COLOR_STYLES.er;
}

export function sortStoresByDisplayOrder<T extends { sigla: string }>(
  stores: T[]
): T[] {
  const orderMap = new Map<string, number>(
    STORE_DISPLAY_ORDER.map((sigla, idx) => [sigla, idx])
  );
  return [...stores].sort((a, b) => {
    const idxA = orderMap.get(a.sigla.trim().toUpperCase()) ?? 999;
    const idxB = orderMap.get(b.sigla.trim().toUpperCase()) ?? 999;
    if (idxA !== idxB) return idxA - idxB;
    return a.sigla.localeCompare(b.sigla, "pt-BR");
  });
}

export function isItemSubstituted(
  item: Pick<
    TransferItem,
    "product_codigo" | "substituted_product_codigo" | "substituted_product_descricao"
  >
): boolean {
  const subCode = (item.substituted_product_codigo ?? "").trim();
  return Boolean(subCode && subCode !== item.product_codigo.trim());
}

export function getEffectiveProduct(
  item: Pick<
    TransferItem,
    | "product_codigo"
    | "product_descricao"
    | "substituted_product_codigo"
    | "substituted_product_descricao"
  >
) {
  const substituted = isItemSubstituted(item);
  return {
    codigo: substituted
      ? (item.substituted_product_codigo ?? item.product_codigo)
      : item.product_codigo,
    descricao: substituted
      ? (item.substituted_product_descricao ?? item.product_descricao)
      : item.product_descricao,
    isSubstituted: substituted,
    originalCodigo: item.product_codigo,
    originalDescricao: item.product_descricao,
  };
}

export const STATUS_ORDER: TransferStatus[] = [
  "aguardando_separacao",
  "em_separacao",
  "aguardando_coleta",
  "enviado",
  "recebido",
];

export const STATUS_META: Record<
  TransferStatus,
  {
    label: string;
    shortLabel: string;
    helperText: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  rascunho: {
    label: "Rascunho",
    shortLabel: "Rascunho",
    helperText: "Visível apenas para o Master antes de enviar à loja.",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    dotClass: "bg-slate-400",
  },
  aguardando_separacao: {
    label: "Aguardando separação",
    shortLabel: "Aguard. separação",
    helperText: "Pedido enviado para a loja. Clique em Iniciar separação para começar.",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
    dotClass: "bg-rose-500",
  },
  em_separacao: {
    label: "Em separação",
    shortLabel: "Em separação",
    helperText: "Confira os produtos, ajuste quantidades se precisar e finalize.",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  aguardando_coleta: {
    label: "Aguardando coleta",
    shortLabel: "Aguard. coleta",
    helperText: "Informe o número da nota, imprima o romaneio 80mm e sinalize quando for coletado.",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-600",
  },
  enviado: {
    label: "Enviado",
    shortLabel: "Enviado",
    helperText: "Mercadoria retirada e a caminho da loja de destino.",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dotClass: "bg-indigo-600",
  },
  recebido: {
    label: "Recebido",
    shortLabel: "Recebido",
    helperText: "Entrega confirmada pela loja de destino.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-600",
  },
};

export function canStartSeparation(
  status: TransferStatus,
  isOriginStore: boolean,
  isMaster: boolean
): boolean {
  return status === "aguardando_separacao" && (isOriginStore || isMaster);
}

export function canStoreEditItems(
  status: TransferStatus,
  isOriginStore: boolean,
  isMaster: boolean
): boolean {
  if (isMaster) {
    return (
      status === "rascunho" ||
      status === "aguardando_separacao" ||
      status === "em_separacao"
    );
  }
  return isOriginStore && status === "em_separacao";
}

export function canEditInvoiceNumber(
  status: TransferStatus,
  isOriginStore: boolean,
  isMaster: boolean
): boolean {
  if (isMaster) {
    return status !== "enviado" && status !== "recebido";
  }
  return (
    isOriginStore &&
    (status === "em_separacao" || status === "aguardando_coleta")
  );
}

export function canPrintRomaneio(status: TransferStatus): boolean {
  return status === "aguardando_coleta";
}

export function canReturnToEditing(
  status: TransferStatus,
  isOriginStore: boolean,
  isMaster: boolean
): boolean {
  return status === "aguardando_coleta" && (isOriginStore || isMaster);
}

export function canMarkCollected(
  status: TransferStatus,
  isOriginStore: boolean,
  isMaster: boolean
): boolean {
  return status === "aguardando_coleta" && (isOriginStore || isMaster);
}

export function canConfirmReceipt(
  status: TransferStatus,
  isDestinationStore: boolean,
  isMaster: boolean
): boolean {
  return status === "enviado" && (isDestinationStore || isMaster);
}

export type DraftSortMode =
  | "insertion"
  | "qty_desc_dest_asc"
  | "dest_asc_qty_desc";

export function sortDraftLines(
  lines: DraftLineItem[],
  mode: DraftSortMode,
  siglaByStoreId: ReadonlyMap<string, string>
): DraftLineItem[] {
  if (mode === "insertion") return lines;

  const getSigla = (storeId: string) =>
    (siglaByStoreId.get(storeId) ?? "").toUpperCase();

  return [...lines].sort((a, b) => {
    const siglaA = getSigla(a.destination_store_id);
    const siglaB = getSigla(b.destination_store_id);

    if (mode === "qty_desc_dest_asc") {
      if (b.qtd_solicitada !== a.qtd_solicitada) {
        return b.qtd_solicitada - a.qtd_solicitada;
      }
      const cmpDest = siglaA.localeCompare(siglaB, "pt-BR");
      if (cmpDest !== 0) return cmpDest;
      return a.product_codigo.localeCompare(b.product_codigo, "pt-BR");
    }

    const cmpDest = siglaA.localeCompare(siglaB, "pt-BR");
    if (cmpDest !== 0) return cmpDest;
    if (b.qtd_solicitada !== a.qtd_solicitada) {
      return b.qtd_solicitada - a.qtd_solicitada;
    }
    return a.product_codigo.localeCompare(b.product_codigo, "pt-BR");
  });
}

export function groupDraftLinesByDestination(
  originStoreId: string,
  lines: DraftLineItem[]
): GroupedDestinationBatch[] {
  const map = new Map<string, DraftLineItem[]>();

  for (const line of lines) {
    if (!line.destination_store_id) {
      throw new Error(`Item ${line.product_codigo} está sem loja de destino.`);
    }
    if (line.destination_store_id === originStoreId) {
      throw new Error(
        `Item ${line.product_codigo}: a loja de destino não pode ser igual à loja de origem.`
      );
    }
    if (!Number.isInteger(line.qtd_solicitada) || line.qtd_solicitada < 1) {
      throw new Error(
        `Item ${line.product_codigo}: quantidade deve ser um número inteiro maior ou igual a 1.`
      );
    }
    const existing = map.get(line.destination_store_id) ?? [];
    existing.push(line);
    map.set(line.destination_store_id, existing);
  }

  return Array.from(map.entries()).map(([destination_store_id, items]) => ({
    destination_store_id,
    items,
    totalSkus: items.length,
    totalUnits: items.reduce((sum, item) => sum + item.qtd_solicitada, 0),
  }));
}

export function groupMultiOriginDraftLines(
  lines: UnifiedDraftItem[],
  siglaByStoreId?: ReadonlyMap<string, string>
): GroupedOriginDestinationBatch[] {
  const map = new Map<string, UnifiedDraftItem[]>();

  for (const line of lines) {
    if (!line.origin_store_id) {
      throw new Error(`Item ${line.product_codigo} está sem loja de origem.`);
    }
    if (!line.destination_store_id) {
      throw new Error(`Item ${line.product_codigo} está sem loja de destino.`);
    }
    if (line.destination_store_id === line.origin_store_id) {
      throw new Error(
        `Item ${line.product_codigo}: a loja de destino não pode ser igual à loja de origem.`
      );
    }
    if (!Number.isInteger(line.qtd_solicitada) || line.qtd_solicitada < 1) {
      throw new Error(
        `Item ${line.product_codigo}: quantidade deve ser um número inteiro maior ou igual a 1.`
      );
    }

    const key = `${line.origin_store_id}__${line.destination_store_id}`;
    const existing = map.get(key) ?? [];
    existing.push(line);
    map.set(key, existing);
  }

  const batches = Array.from(map.values()).map((items) => ({
    origin_store_id: items[0].origin_store_id,
    destination_store_id: items[0].destination_store_id,
    items,
    totalSkus: items.length,
    totalUnits: items.reduce((sum, item) => sum + item.qtd_solicitada, 0),
  }));

  if (siglaByStoreId) {
    batches.sort((a, b) => {
      const oA = siglaByStoreId.get(a.origin_store_id) ?? "";
      const oB = siglaByStoreId.get(b.origin_store_id) ?? "";
      const cmpO = oA.localeCompare(oB, "pt-BR");
      if (cmpO !== 0) return cmpO;
      const dA = siglaByStoreId.get(a.destination_store_id) ?? "";
      const dB = siglaByStoreId.get(b.destination_store_id) ?? "";
      return dA.localeCompare(dB, "pt-BR");
    });
  }

  return batches;
}

export function summarizeTransferItems(items: TransferItem[]): TransferSummary {
  let totalSkusAtivos = 0;
  let totalSkusZerados = 0;
  let totalUnidadesSolicitadas = 0;
  let totalUnidadesEnviadas = 0;
  let totalConferidos = 0;
  let totalAlterados = 0;
  let totalSubstituidos = 0;

  for (const item of items) {
    totalUnidadesSolicitadas += item.qtd_solicitada;
    const isZero = item.removido || item.qtd_enviada === 0;
    const substituted = isItemSubstituted(item);

    if (isZero) {
      totalSkusZerados += 1;
    } else {
      totalSkusAtivos += 1;
      totalUnidadesEnviadas += item.qtd_enviada;
    }
    if (item.conferido) {
      totalConferidos += 1;
    }
    if (substituted) {
      totalSubstituidos += 1;
    }
    const changed =
      item.alterado_pela_loja ||
      item.removido ||
      substituted ||
      item.qtd_enviada !== item.qtd_solicitada;
    if (changed) {
      totalAlterados += 1;
    }
  }

  return {
    totalSkusAtivos,
    totalSkusZerados,
    totalUnidadesSolicitadas,
    totalUnidadesEnviadas,
    totalConferidos,
    totalAlterados,
    totalSubstituidos,
    hasStoreChanges: totalAlterados > 0,
  };
}

export function calculateMasterProgress(
  transfers: Transfer[]
): MasterProgressMetrics {
  const active = transfers.filter((t) => t.status !== "rascunho");
  let aguardandoSeparacao = 0;
  let emSeparacao = 0;
  let aguardandoColeta = 0;
  let enviado = 0;
  let recebido = 0;
  let alteradasPelaLoja = 0;
  let totalUnidadesConfirmadas = 0;

  const byOriginMap = new Map<
    string,
    {
      storeId: string;
      sigla: string;
      total: number;
      aguardandoSeparacao: number;
      emSeparacao: number;
      aguardandoColeta: number;
      enviado: number;
      recebido: number;
      alteradas: number;
    }
  >();

  for (const t of active) {
    if (t.status === "aguardando_separacao") aguardandoSeparacao += 1;
    if (t.status === "em_separacao") emSeparacao += 1;
    if (t.status === "aguardando_coleta") aguardandoColeta += 1;
    if (t.status === "enviado") enviado += 1;
    if (t.status === "recebido") recebido += 1;
    if (t.has_store_changes) alteradasPelaLoja += 1;

    const sum = summarizeTransferItems(t.items ?? []);
    totalUnidadesConfirmadas += sum.totalUnidadesEnviadas;

    const entry = byOriginMap.get(t.origin_store_id) ?? {
      storeId: t.origin_store_id,
      sigla: t.origin_store?.sigla ?? "—",
      total: 0,
      aguardandoSeparacao: 0,
      emSeparacao: 0,
      aguardandoColeta: 0,
      enviado: 0,
      recebido: 0,
      alteradas: 0,
    };
    entry.total += 1;
    if (t.status === "aguardando_separacao") entry.aguardandoSeparacao += 1;
    if (t.status === "em_separacao") entry.emSeparacao += 1;
    if (t.status === "aguardando_coleta") entry.aguardandoColeta += 1;
    if (t.status === "enviado") entry.enviado += 1;
    if (t.status === "recebido") entry.recebido += 1;
    if (t.has_store_changes) entry.alteradas += 1;
    byOriginMap.set(t.origin_store_id, entry);
  }

  const total = active.length;
  const percentualConcluido =
    total > 0 ? Math.round((recebido / total) * 100) : 0;
  const percentualExpedido =
    total > 0 ? Math.round(((enviado + recebido) / total) * 100) : 0;

  const porLojaOrigem = sortStoresByDisplayOrder(
    Array.from(byOriginMap.values())
  );

  return {
    total,
    aguardandoSeparacao,
    emSeparacao,
    aguardandoColeta,
    enviado,
    recebido,
    alteradasPelaLoja,
    totalUnidadesConfirmadas,
    percentualConcluido,
    percentualExpedido,
    porLojaOrigem,
  };
}

export function formatTransferNumber(numero: number): string {
  return String(numero).padStart(4, "0");
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return "";
  const [year, month, day] = isoDate.slice(0, 10).split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

export function formatDateTimeBR(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return "—";
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getStatusTimestampPatch(
  nextStatus: TransferStatus,
  nowIso: string = new Date().toISOString()
): Record<string, string> {
  if (nextStatus === "em_separacao") {
    return { started_separating_at: nowIso };
  }
  if (nextStatus === "aguardando_coleta") {
    return { separated_at: nowIso };
  }
  if (nextStatus === "enviado") {
    return { sent_at: nowIso };
  }
  if (nextStatus === "recebido") {
    return { received_at: nowIso };
  }
  return {};
}
