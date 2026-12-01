import type {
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
  "criado",
  "separando",
  "separado",
  "enviado",
];

export const STATUS_META: Record<
  TransferStatus,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotClass: string;
    nextStatus: TransferStatus | null;
    nextActionLabel: string | null;
  }
> = {
  rascunho: {
    label: "Rascunho",
    shortLabel: "Rascunho",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    dotClass: "bg-slate-400",
    nextStatus: "criado",
    nextActionLabel: "Enviar para Loja",
  },
  criado: {
    label: "Criado",
    shortLabel: "Criado",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-500",
    nextStatus: "separando",
    nextActionLabel: "Iniciar Separação",
  },
  separando: {
    label: "Separando",
    shortLabel: "Separando",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
    nextStatus: "separado",
    nextActionLabel: "Marcar como Separado",
  },
  separado: {
    label: "Separado",
    shortLabel: "Separado",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dotClass: "bg-indigo-500",
    nextStatus: "enviado",
    nextActionLabel: "Marcar como Enviado",
  },
  enviado: {
    label: "Enviado",
    shortLabel: "Enviado",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
    nextStatus: null,
    nextActionLabel: null,
  },
};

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

    // dest_asc_qty_desc: PARA A-Z, depois maiores quantidades primeiro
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
  if (nextStatus === "separando") {
    return { started_separating_at: nowIso };
  }
  if (nextStatus === "separado") {
    return { separated_at: nowIso };
  }
  if (nextStatus === "enviado") {
    return { sent_at: nowIso };
  }
  return {};
}
