"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ThermalRomaneio } from "@/components/ThermalRomaneio";
import type { Transfer } from "@/types/database";

function BatchPrintContent() {
  const searchParams = useSearchParams();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddress, setShowAddress] = useState(true);
  const [showZeroed, setShowZeroed] = useState(false);

  const dateFilter = searchParams.get("date") ?? "";
  const originFilter = searchParams.get("origin") ?? "";
  const statusFilter = searchParams.get("status") ?? "";

  const loadBatch = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      let query = supabase
        .from("transfers")
        .select(
          `
          *,
          origin_store:stores!transfers_origin_store_id_fkey(*),
          destination_store:stores!transfers_destination_store_id_fkey(*),
          items:transfer_items(*)
        `
        )
        .order("order_date", { ascending: false })
        .order("numero", { ascending: true });

      if (dateFilter) query = query.eq("order_date", dateFilter);
      if (originFilter) query = query.eq("origin_store_id", originFilter);
      if (statusFilter) query = query.eq("status", statusFilter);

      const { data } = await query.limit(50);
      if (data) setTransfers(data as Transfer[]);
    } finally {
      setLoading(false);
    }
  }, [dateFilter, originFilter, statusFilter]);

  useEffect(() => {
    void loadBatch();
  }, [loadBatch]);

  async function handlePrintAll() {
    const supabase = createClient();
    const nowIso = new Date().toISOString();
    await Promise.all(
      transfers.map((t) =>
        supabase
          .from("transfers")
          .update({
            print_count: (t.print_count ?? 0) + 1,
            last_printed_at: nowIso,
          })
          .eq("id", t.id)
      )
    );
    window.print();
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
        <p className="mt-2 text-sm">Carregando lote para impressão...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Painel
            </Link>
            <h1 className="mt-1 text-lg font-bold text-slate-900">
              Impressão em Lote • {transfers.length} Romaneio(s) (80mm)
            </h1>
            <p className="text-xs text-slate-500">
              Cada destino será impresso com quebra de página automática para
              corte na Bematech MP-TH.
            </p>
          </div>

          <button
            type="button"
            disabled={transfers.length === 0}
            onClick={() => void handlePrintAll()}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            Imprimir Todos ({transfers.length})
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs font-medium text-slate-700">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showAddress}
              onChange={(e) => setShowAddress(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Incluir endereço/CNPJ do destino
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showZeroed}
              onChange={(e) => setShowZeroed(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Listar itens zerados no rodapé
          </label>
        </div>
      </div>

      <div className="thermal-print-container flex flex-col items-center gap-6 print:block print:gap-0">
        {transfers.map((t) => (
          <ThermalRomaneio
            key={t.id}
            transfer={t}
            items={t.items ?? []}
            showAddress={showAddress}
            showZeroedItems={showZeroed}
            pageBreakAfter
          />
        ))}
      </div>
    </div>
  );
}

export default function BatchPrintPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
        </div>
      }
    >
      <BatchPrintContent />
    </Suspense>
  );
}
