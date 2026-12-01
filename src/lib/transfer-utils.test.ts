import { describe, expect, it } from "vitest";
import {
  formatDateBR,
  formatTransferNumber,
  getEffectiveProduct,
  getStatusTimestampPatch,
  groupDraftLinesByDestination,
  isItemSubstituted,
  STATUS_META,
  STATUS_ORDER,
  summarizeTransferItems,
} from "./transfer-utils";
import type { TransferItem } from "@/types/database";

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

  it("calcula resumo comparativo entre pedido do Master e alteracoes da Loja", () => {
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

  it("define ordem correta dos status e timestamps de transicao", () => {
    expect(STATUS_ORDER).toEqual(["criado", "separando", "separado", "enviado"]);
    expect(STATUS_META.criado.nextStatus).toBe("separando");
    expect(STATUS_META.separando.nextStatus).toBe("separado");
    expect(STATUS_META.separado.nextStatus).toBe("enviado");
    expect(STATUS_META.enviado.nextStatus).toBeNull();

    expect(getStatusTimestampPatch("separando", "2026-12-01T10:00:00Z")).toEqual({
      started_separating_at: "2026-12-01T10:00:00Z",
    });
    expect(getStatusTimestampPatch("separado", "2026-12-01T11:00:00Z")).toEqual({
      separated_at: "2026-12-01T11:00:00Z",
    });
    expect(getStatusTimestampPatch("enviado", "2026-12-01T12:00:00Z")).toEqual({
      sent_at: "2026-12-01T12:00:00Z",
    });
  });

  it("formata numero do romaneio e data brasileira", () => {
    expect(formatTransferNumber(7)).toBe("0007");
    expect(formatTransferNumber(1245)).toBe("1245");
    expect(formatDateBR("2026-12-01")).toBe("01/12/2026");
  });
});
