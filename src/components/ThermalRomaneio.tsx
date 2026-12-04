"use client";

import {
  formatDateBR,
  formatDateTimeBR,
  formatTransferNumber,
  getEffectiveProduct,
  STATUS_META,
  summarizeTransferItems,
} from "@/lib/transfer-utils";
import type { Transfer, TransferItem } from "@/types/database";

interface ThermalRomaneioProps {
  transfer: Transfer;
  items: TransferItem[];
  showAddress?: boolean;
  showZeroedItems?: boolean;
  pageBreakAfter?: boolean;
}

export function ThermalRomaneio({
  transfer,
  items,
  showAddress = true,
  showZeroedItems = false,
  pageBreakAfter = false,
}: ThermalRomaneioProps) {
  const activeItems = items.filter((i) => !i.removido && i.qtd_enviada > 0);
  const zeroedItems = items.filter((i) => i.removido || i.qtd_enviada === 0);
  const summary = summarizeTransferItems(items);

  const origin = transfer.origin_store;
  const dest = transfer.destination_store;
  const printedNow = formatDateTimeBR(new Date().toISOString());

  return (
    <article
      className={`thermal-sheet mx-auto border border-slate-300 shadow-sm print:border-none print:shadow-none ${
        pageBreakAfter ? "thermal-sheet-break" : ""
      }`}
    >
      {/* Cabeçalho — Pedido de Transferência em menor destaque */}
      <div className="border-b-2 border-black pb-1.5 text-center">
        <p className="text-[11px] font-extrabold uppercase tracking-wider">
          CP KORINTHOS • TRANSFERÊNCIA
        </p>
        <p className="mt-0.5 text-[9px] font-semibold">
          Pedido de Transferência:{" "}
          <span className="thermal-mono font-bold">
            #{formatTransferNumber(transfer.numero)}
          </span>
          {" • "}
          {STATUS_META[transfer.status]?.shortLabel ?? transfer.status}
        </p>
        <p className="mt-0.5 text-[8.5px]">
          Emissão: {printedNow}
          {transfer.print_count > 0 ? ` • ${transfer.print_count + 1}ª VIA` : ""}
        </p>
      </div>

      {/* DE / PARA com destaque máximo no Destino (caixa) */}
      <div className="mt-2 space-y-1.5 border-b border-dashed border-black pb-2 text-[10px]">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="font-bold">DE: </span>
            <span className="text-[13px] font-black">
              {origin?.sigla ?? "—"}
            </span>
            {origin?.nome_exibicao &&
              origin.nome_exibicao !== `Loja ${origin.sigla}` &&
              origin.nome_exibicao !== origin.sigla && (
                <span className="ml-1 text-[10px] font-bold">
                  ({origin.nome_exibicao})
                </span>
              )}
          </div>
          {origin?.bpcs && (
            <span className="thermal-mono text-[10px] font-bold">
              BPCS {origin.bpcs}
            </span>
          )}
        </div>
        {origin?.telefone && (
          <p className="text-[9px]">Tel. Origem: {origin.telefone}</p>
        )}

        {/* Destino em destaque invertido para fácil leitura na caixa */}
        <div className="mt-1 rounded border-2 border-black bg-black px-2 py-1.5 text-white">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase">PARA: </span>
              <span className="text-[16px] font-black tracking-wide">
                {dest?.sigla ?? "—"}
              </span>
            </div>
            {dest?.bpcs && (
              <span className="thermal-mono text-[11px] font-bold">
                BPCS {dest.bpcs}
              </span>
            )}
          </div>
          {dest?.nome_exibicao &&
            dest.nome_exibicao !== `Loja ${dest.sigla}` &&
            dest.nome_exibicao !== dest.sigla && (
              <p className="text-[10px] font-bold">{dest.nome_exibicao}</p>
            )}
        </div>

        {showAddress && dest && (
          <div className="pt-0.5 text-[9px] leading-tight">
            <p className="font-semibold">{dest.logradouro}</p>
            <p>
              {dest.lucs ? `Lucs: ${dest.lucs} • ` : ""}
              {dest.telefone ? `Tel: ${dest.telefone}` : ""}
            </p>
            <p className="thermal-mono text-[8.5px]">
              CNPJ: {dest.cnpj} • IE: {dest.ie}
            </p>
          </div>
        )}
      </div>

      {/* NÚMERO DA NOTA em destaque principal + Data e Total */}
      <div className="mt-2 border-b border-dashed border-black pb-2">
        <div className="rounded border-2 border-black px-2 py-1.5 text-center">
          <p className="text-[9px] font-extrabold uppercase tracking-wider">
            NÚMERO DA NOTA
          </p>
          <p className="thermal-mono mt-0.5 text-[16px] font-black tracking-wide">
            {transfer.pedido_erp ? transfer.pedido_erp : "__________________"}
          </p>
        </div>

        <div className="mt-1.5 flex items-baseline justify-between text-[10px]">
          <div>
            <span className="font-bold">DATA: </span>
            <span className="thermal-mono font-bold">
              {formatDateBR(transfer.order_date)}
            </span>
          </div>
          <div>
            <span className="font-bold">TOTAL UN.: </span>
            <span className="thermal-mono text-[12px] font-black">
              {summary.totalUnidadesEnviadas}
            </span>
          </div>
        </div>

        {transfer.observacao_master && (
          <p className="mt-1 text-[9px]">
            <span className="font-bold">OBS: </span>
            {transfer.observacao_master}
          </p>
        )}
      </div>

      {/* Cabeçalho da Lista de Produtos */}
      <div className="mt-1.5 border-b border-black pb-1 text-[9.5px] font-extrabold uppercase">
        <div className="flex items-center justify-between">
          <span>[ ] CÓD. / PRODUTO</span>
          <span>QTD</span>
        </div>
      </div>

      {/* Itens para Separação */}
      {activeItems.length === 0 ? (
        <p className="py-4 text-center text-[10px] font-bold">
          Nenhum item ativo para separação.
        </p>
      ) : (
        <div className="divide-y divide-dashed divide-black/60">
          {activeItems.map((item) => {
            const changed = item.qtd_enviada !== item.qtd_solicitada;
            const effective = getEffectiveProduct(item);
            return (
              <div key={item.id} className="py-1.5 text-[10px] leading-snug">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="thermal-mono mr-1.5 font-black">
                      [ ] {effective.codigo}
                    </span>
                    {changed && (
                      <span className="text-[8.5px] font-bold">
                        (sol:{item.qtd_solicitada})
                      </span>
                    )}
                    <p className="mt-0.5 break-words text-[10px] font-semibold">
                      {effective.descricao}
                    </p>
                    {effective.isSubstituted && (
                      <p className="text-[8.5px] font-bold">
                        * Subst. cód. original {effective.originalCodigo}
                      </p>
                    )}
                    {item.observacao_loja && (
                      <p className="text-[8.5px] italic">
                        Obs: {item.observacao_loja}
                      </p>
                    )}
                  </div>
                  <div className="thermal-mono shrink-0 pl-1 text-right text-[14px] font-black">
                    {item.qtd_enviada}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Resumo Total */}
      <div className="mt-1.5 border-y-2 border-black py-1.5 text-[10.5px] font-black">
        <div className="flex justify-between">
          <span>PRODUTOS: {summary.totalSkusAtivos}</span>
          <span>TOTAL UNID.: {summary.totalUnidadesEnviadas}</span>
        </div>
      </div>

      {/* Opcional: Itens Zerados */}
      {showZeroedItems && zeroedItems.length > 0 && (
        <div className="mt-2 border-b border-dashed border-black pb-1.5 text-[9px]">
          <p className="font-extrabold uppercase">
            ITENS NÃO ENVIADOS / ZERADOS ({zeroedItems.length}):
          </p>
          {zeroedItems.map((z) => (
            <p key={z.id} className="mt-0.5 leading-tight">
              •{" "}
              <span className="thermal-mono font-bold">{z.product_codigo}</span>{" "}
              {z.product_descricao} (sol: {z.qtd_solicitada})
              {z.observacao_loja ? ` — ${z.observacao_loja}` : ""}
            </p>
          ))}
        </div>
      )}

      {/* Rodapé de Conferência e Recebimento */}
      <div className="mt-3 space-y-2.5 text-[10px]">
        <div className="flex justify-between">
          <span className="font-bold">VOLUMES / CAIXAS:</span>
          <span className="thermal-mono">_____ de _____</span>
        </div>
        <div>
          <p className="font-bold">SEPARADO POR (VISTO):</p>
          <div className="mt-3 border-b border-black" />
        </div>
        <div>
          <p className="font-bold">RECEBIDO POR:</p>
          <div className="mt-3 border-b border-black" />
        </div>
        <div className="flex justify-between pt-0.5">
          <span className="font-bold">DATA RECEBIMENTO:</span>
          <span className="thermal-mono">____/____/________</span>
        </div>
      </div>

      <p className="mt-3 text-center text-[8px] uppercase tracking-wider">
        --- Conferir mercadoria no recebimento ---
      </p>
    </article>
  );
}
