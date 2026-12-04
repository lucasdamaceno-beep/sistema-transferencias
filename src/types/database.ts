export type UserRole = "master" | "loja";

export type StoreTipo = "loja" | "er";

export type TransferStatus =
  | "rascunho"
  | "aguardando_separacao"
  | "em_separacao"
  | "aguardando_coleta"
  | "enviado"
  | "recebido";

export type TransferLogAction =
  | "alterou_qtd"
  | "zerou_item"
  | "restaurou_item"
  | "status_alterado"
  | "substituiu_produto"
  | "removeu_substituicao";

export interface Store {
  id: string;
  sigla: string;
  nome_exibicao: string;
  tipo: StoreTipo;
  bpcs: string;
  razao_social: string;
  cnpj: string;
  ie: string;
  logradouro: string;
  telefone: string;
  lucs: string;
  ativo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Profile {
  id: string;
  email: string;
  nome: string;
  role: UserRole;
  store_id: string | null;
  store?: Store | null;
}

export interface Product {
  codigo: string;
  descricao: string;
  emb?: string;
  ncm?: string;
  updated_at?: string;
}

export interface ProductImport {
  id: string;
  filename: string;
  total_rows: number;
  unique_products: number;
  encoding_detected: string;
  delimiter_detected: string;
  imported_by: string | null;
  imported_by_email: string;
  created_at: string;
}

export interface TransferItem {
  id: string;
  transfer_id: string;
  product_codigo: string;
  product_descricao: string;
  substituted_product_codigo?: string | null;
  substituted_product_descricao?: string | null;
  qtd_solicitada: number;
  qtd_enviada: number;
  conferido: boolean;
  removido: boolean;
  observacao_loja: string;
  alterado_pela_loja: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface Transfer {
  id: string;
  numero: number;
  origin_store_id: string;
  destination_store_id: string;
  order_date: string; // YYYY-MM-DD
  pedido_erp: string;
  observacao_master: string;
  status: TransferStatus;
  has_store_changes: boolean;
  print_count: number;
  collected_by_name?: string;
  received_by_name?: string;
  received_at?: string | null;
  received_notes?: string;
  started_separating_at: string | null;
  separated_at: string | null;
  sent_at: string | null;
  last_printed_at: string | null;
  created_by: string | null;
  created_by_email: string;
  created_at: string;
  updated_at: string;
  origin_store?: Store;
  destination_store?: Store;
  items?: TransferItem[];
}

export interface TransferItemLog {
  id: string;
  transfer_id: string;
  transfer_item_id: string | null;
  product_codigo: string;
  product_descricao: string;
  qtd_anterior: number;
  qtd_nova: number;
  acao: TransferLogAction;
  observacao: string;
  changed_by: string | null;
  changed_by_email: string;
  created_at: string;
}

export interface UnifiedDraftItem {
  tempId: string;
  origin_store_id: string;
  destination_store_id: string;
  product_codigo: string;
  product_descricao: string;
  qtd_solicitada: number;
}

export interface TransferDraft {
  id: string;
  order_date: string;
  observacao_master: string;
  items_json: UnifiedDraftItem[];
  created_by: string | null;
  created_by_email: string;
  created_at: string;
  updated_at: string;
}
