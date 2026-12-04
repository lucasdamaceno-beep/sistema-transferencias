import { describe, expect, it } from "vitest";
import {
  calculateMasterProgress,
  canConfirmReceipt,
  canEditInvoiceNumber,
  canMarkCollected,
  canPrintRomaneio,
  canReturnToEditing,
  canStartSeparation,
  canStoreEditItems,
  formatDateBR,
  formatTransferNumber,
  getEffectiveProduct,
  getStatusTimestampPatch,
  getStoreColorStyle,
  groupDraftLinesByDestination,
  groupMultiOriginDraftLines,
  isItemSubstituted,
  sortDraftLines,
  sortStoresByDisplayOrder,
  STATUS_ORDER,
  STORE_DISPLAY_ORDER,
  summarizeTransferItems,
} from "./transfer-utils";
import type { Transfer, TransferItem } from "@/types/database";

describe("transfer-utils", () => {
  it("agrupa itens lancados pelo Master por loja de destino preservando totais", () => {
    const grouped = groupDraftLinesByDestination("store-ita", [
      {
        tempId: "1",
        product_codigo: "90363",
        product_descricao: "QDB BASE LIQ",
        qtd_solicitada: 1,
        destination_store_id: "store-api",
      },
      {
        tempId: "2",
        product_codigo: "94321",
        product_descricao: "CBEM SPLSH",
        qtd_solicitada: 8,
        destination_store_id: "store-iva",
      },
      {
        tempId: "3",
        product_codigo: "89366",
        product_descricao: "NSPA SPLSH",
        qtd_solicitada: 5,
        destination_store_id: "store-iva",
      },
    ]);

    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({
      destination_store_id: "store-api",
      totalSkus: 1,
      totalUnits: 1,
    });
    expect(grouped[1]).toMatchObject({
      destination_store_id: "store-iva",
      totalSkus: 2,
      totalUnits: 13,
    });
  });

  it("impede transferencia com destino igual a origem", () => {
    expect(() =>
      groupDraftLinesByDestination("store-ita", [
        {
          tempId: "1",
          product_codigo: "90363",
          product_descricao: "QDB BASE",
          qtd_solicitada: 2,
          destination_store_id: "store-ita",
        },
      ])
    ).toThrow(/igual à loja de origem/);
  });

  it("calcula resumo comparativo entre quantidade solicitada e confirmada", () => {
    const items: TransferItem[] = [
      {
        id: "i1",
        transfer_id: "t1",
        product_codigo: "90363",
        product_descricao: "PROD A",
        qtd_solicitada: 8,
        qtd_enviada: 5,
        conferido: true,
        removido: false,
        observacao_loja: "Apenas 5 em estoque",
        alterado_pela_loja: true,
        sort_order: 0,
      },
      {
        id: "i2",
        transfer_id: "t1",
        product_codigo: "94321",
        product_descricao: "PROD B",
        qtd_solicitada: 4,
        qtd_enviada: 0,
        conferido: true,
        removido: true,
        observacao_loja: "Zerado",
        alterado_pela_loja: true,
        sort_order: 1,
      },
      {
        id: "i3",
        transfer_id: "t1",
        product_codigo: "52898",
        product_descricao: "PROD C",
        qtd_solicitada: 3,
        qtd_enviada: 3,
        conferido: false,
        removido: false,
        observacao_loja: "",
        alterado_pela_loja: false,
        sort_order: 2,
      },
    ];

    const summary = summarizeTransferItems(items);
    expect(summary).toEqual({
      totalSkusAtivos: 2,
      totalSkusZerados: 1,
      totalUnidadesSolicitadas: 15,
      totalUnidadesEnviadas: 8,
      totalConferidos: 2,
      totalAlterados: 2,
      totalSubstituidos: 0,
      hasStoreChanges: true,
    });
  });

  it("reconhece item substituido pela loja e retorna produto efetivo para separacao/romaneio", () => {
    const substitutedItem: TransferItem = {
      id: "i4",
      transfer_id: "t1",
      product_codigo: "94321",
      product_descricao: "CBEM DES COL V3 200ml",
      substituted_product_codigo: "95801",
      substituted_product_descricao: "NSPA OL GLOR 200ml",
      qtd_solicitada: 6,
      qtd_enviada: 6,
      conferido: false,
      removido: false,
      observacao_loja: "Substituido por falta",
      alterado_pela_loja: true,
      sort_order: 0,
    };

    expect(isItemSubstituted(substitutedItem)).toBe(true);
    expect(getEffectiveProduct(substitutedItem)).toEqual({
      codigo: "95801",
      descricao: "NSPA OL GLOR 200ml",
      isSubstituted: true,
      originalCodigo: "94321",
      originalDescricao: "CBEM DES COL V3 200ml",
    });

    const summary = summarizeTransferItems([substitutedItem]);
    expect(summary.totalSubstituidos).toBe(1);
    expect(summary.totalAlterados).toBe(1);
    expect(summary.hasStoreChanges).toBe(true);
  });

  it("valida o fluxo de 5 etapas e travas estritas por etapa (incluindo Aguardando separacao e Numero da Nota)", () => {
    expect(STATUS_ORDER).toEqual([
      "aguardando_separacao",
      "em_separacao",
      "aguardando_coleta",
      "enviado",
      "recebido",
    ]);

    // Iniciar separação: apenas aguardando_separacao
    expect(canStartSeparation("aguardando_separacao", true, false)).toBe(true);
    expect(canStartSeparation("em_separacao", true, false)).toBe(false);

    // Edição de produtos pela loja: APENAS em_separacao
    expect(canStoreEditItems("aguardando_separacao", true, false)).toBe(false);
    expect(canStoreEditItems("em_separacao", true, false)).toBe(true);
    expect(canStoreEditItems("aguardando_coleta", true, false)).toBe(false);
    expect(canStoreEditItems("enviado", true, false)).toBe(false);
    expect(canStoreEditItems("recebido", true, false)).toBe(false);
    expect(canStoreEditItems("em_separacao", false, false)).toBe(false);

    // Edição do Número da Nota: liberada em em_separacao e aguardando_coleta
    expect(canEditInvoiceNumber("aguardando_separacao", true, false)).toBe(false);
    expect(canEditInvoiceNumber("em_separacao", true, false)).toBe(true);
    expect(canEditInvoiceNumber("aguardando_coleta", true, false)).toBe(true);
    expect(canEditInvoiceNumber("enviado", true, false)).toBe(false);

    // Impressão: EXCLUSIVA em aguardando_coleta
    expect(canPrintRomaneio("aguardando_separacao")).toBe(false);
    expect(canPrintRomaneio("em_separacao")).toBe(false);
    expect(canPrintRomaneio("aguardando_coleta")).toBe(true);
    expect(canPrintRomaneio("enviado")).toBe(false);
    expect(canPrintRomaneio("recebido")).toBe(false);

    // Voltar para edição e coletar: apenas aguardando_coleta
    expect(canReturnToEditing("aguardando_coleta", true, false)).toBe(true);
    expect(canReturnToEditing("enviado", true, false)).toBe(false);
    expect(canMarkCollected("aguardando_coleta", true, false)).toBe(true);
    expect(canMarkCollected("em_separacao", true, false)).toBe(false);

    // Confirmar recebimento: apenas enviado pela loja destino
    expect(canConfirmReceipt("enviado", true, false)).toBe(true);
    expect(canConfirmReceipt("enviado", false, false)).toBe(false);
    expect(canConfirmReceipt("aguardando_coleta", true, false)).toBe(false);
    expect(canConfirmReceipt("recebido", true, false)).toBe(false);

    expect(
      getStatusTimestampPatch("aguardando_coleta", "2026-12-04T10:00:00Z")
    ).toEqual({
      separated_at: "2026-12-04T10:00:00Z",
    });
    expect(
      getStatusTimestampPatch("recebido", "2026-12-04T15:00:00Z")
    ).toEqual({
      received_at: "2026-12-04T15:00:00Z",
    });
  });

  it("ordena lojas exatamente na ordem solicitada e agrupa cores", () => {
    const shuffled = [
      { sigla: "ER COB" },
      { sigla: "ANG" },
      { sigla: "SHO" },
      { sigla: "ER ITA" },
      { sigla: "ITA" },
      { sigla: "MAX" },
      { sigla: "IVA" },
      { sigla: "PAB" },
      { sigla: "COB" },
      { sigla: "IRE" },
      { sigla: "API" },
      { sigla: "ER IVA" },
    ];
    const ordered = sortStoresByDisplayOrder(shuffled).map((s) => s.sigla);
    expect(ordered).toEqual([...STORE_DISPLAY_ORDER]);

    expect(getStoreColorStyle("ITA").group).toBe("grupo1");
    expect(getStoreColorStyle("SHO").group).toBe("grupo1");
    expect(getStoreColorStyle("IVA").group).toBe("grupo1");

    expect(getStoreColorStyle("COB").group).toBe("grupo2");
    expect(getStoreColorStyle("IRE").group).toBe("grupo2");
    expect(getStoreColorStyle("PAB").group).toBe("grupo2");

    expect(getStoreColorStyle("MAX").group).toBe("grupo3");
    expect(getStoreColorStyle("API").group).toBe("grupo3");
    expect(getStoreColorStyle("ANG").group).toBe("grupo3");

    expect(getStoreColorStyle("ER ITA").group).toBe("er");
    expect(getStoreColorStyle("ER IVA").group).toBe("er");
    expect(getStoreColorStyle("ER COB").group).toBe("er");
  });

  it("calcula progresso gerencial para o Painel do Master", () => {
    const base = {
      numero: 1,
      destination_store_id: "s-iva",
      order_date: "2026-12-04",
      pedido_erp: "",
      observacao_master: "",
      has_store_changes: false,
      print_count: 0,
      started_separating_at: null,
      separated_at: null,
      sent_at: null,
      last_printed_at: null,
      created_by: null,
      created_by_email: "",
      created_at: "2026-12-04T09:00:00Z",
      updated_at: "2026-12-04T09:00:00Z",
      items: [],
    };

    const list: Transfer[] = [
      {
        ...base,
        id: "t1",
        origin_store_id: "s-ita",
        status: "em_separacao",
        origin_store: { sigla: "ITA" } as Transfer["origin_store"],
      },
      {
        ...base,
        id: "t2",
        origin_store_id: "s-ita",
        status: "aguardando_coleta",
        has_store_changes: true,
        origin_store: { sigla: "ITA" } as Transfer["origin_store"],
      },
      {
        ...base,
        id: "t3",
        origin_store_id: "s-sho",
        status: "enviado",
        origin_store: { sigla: "SHO" } as Transfer["origin_store"],
      },
      {
        ...base,
        id: "t4",
        origin_store_id: "s-sho",
        status: "recebido",
        origin_store: { sigla: "SHO" } as Transfer["origin_store"],
      },
    ];

    const metrics = calculateMasterProgress(list);
    expect(metrics.total).toBe(4);
    expect(metrics.emSeparacao).toBe(1);
    expect(metrics.aguardandoColeta).toBe(1);
    expect(metrics.enviado).toBe(1);
    expect(metrics.recebido).toBe(1);
    expect(metrics.alteradasPelaLoja).toBe(1);
    expect(metrics.percentualConcluido).toBe(25);
    expect(metrics.percentualExpedido).toBe(50);
    expect(metrics.porLojaOrigem).toHaveLength(2);
    expect(metrics.porLojaOrigem[0].sigla).toBe("ITA");
    expect(metrics.porLojaOrigem[1].sigla).toBe("SHO");
  });

  it("ordena linhas do rascunho por maior quantidade + PARA A-Z e por PARA A-Z + maior quantidade", () => {
    const siglas = new Map([
      ["s-api", "API"],
      ["s-iva", "IVA"],
      ["s-pab", "PAB"],
    ]);
    const draft = [
      {
        tempId: "1",
        product_codigo: "90636",
        product_descricao: "PROD API",
        qtd_solicitada: 1,
        destination_store_id: "s-api",
      },
      {
        tempId: "2",
        product_codigo: "94321",
        product_descricao: "PROD IVA 8",
        qtd_solicitada: 8,
        destination_store_id: "s-iva",
      },
      {
        tempId: "3",
        product_codigo: "95801",
        product_descricao: "PROD PAB 6",
        qtd_solicitada: 6,
        destination_store_id: "s-pab",
      },
      {
        tempId: "4",
        product_codigo: "86754",
        product_descricao: "PROD IVA 6",
        qtd_solicitada: 6,
        destination_store_id: "s-iva",
      },
    ];

    const byQtyThenDest = sortDraftLines(draft, "qty_desc_dest_asc", siglas);
    expect(
      byQtyThenDest.map(
        (x) => `${x.qtd_solicitada}-${siglas.get(x.destination_store_id)}`
      )
    ).toEqual(["8-IVA", "6-IVA", "6-PAB", "1-API"]);

    const byDestThenQty = sortDraftLines(draft, "dest_asc_qty_desc", siglas);
    expect(
      byDestThenQty.map(
        (x) => `${siglas.get(x.destination_store_id)}-${x.qtd_solicitada}`
      )
    ).toEqual(["API-1", "IVA-8", "IVA-6", "PAB-6"]);
  });

  it("agrupa itens de multiplas lojas de origem simultaneamente por par origem->destino", () => {
    const siglas = new Map([
      ["s-ita", "ITA"],
      ["s-sho", "SHO"],
      ["s-iva", "IVA"],
      ["s-cob", "COB"],
    ]);

    const batches = groupMultiOriginDraftLines(
      [
        {
          tempId: "1",
          origin_store_id: "s-sho",
          destination_store_id: "s-cob",
          product_codigo: "57759",
          product_descricao: "PROD SHO",
          qtd_solicitada: 2,
        },
        {
          tempId: "2",
          origin_store_id: "s-ita",
          destination_store_id: "s-iva",
          product_codigo: "94321",
          product_descricao: "PROD ITA 1",
          qtd_solicitada: 8,
        },
        {
          tempId: "3",
          origin_store_id: "s-ita",
          destination_store_id: "s-iva",
          product_codigo: "86754",
          product_descricao: "PROD ITA 2",
          qtd_solicitada: 4,
        },
      ],
      siglas
    );

    expect(batches).toHaveLength(2);
    expect(batches[0]).toMatchObject({
      origin_store_id: "s-ita",
      destination_store_id: "s-iva",
      totalSkus: 2,
      totalUnits: 12,
    });
    expect(batches[1]).toMatchObject({
      origin_store_id: "s-sho",
      destination_store_id: "s-cob",
      totalSkus: 1,
      totalUnits: 2,
    });
  });

  it("formata numero do romaneio e data brasileira", () => {
    expect(formatTransferNumber(7)).toBe("0007");
    expect(formatTransferNumber(1245)).toBe("1245");
    expect(formatDateBR("2026-12-01")).toBe("01/12/2026");
  });
});
