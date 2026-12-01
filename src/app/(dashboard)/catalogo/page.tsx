"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Loader2,
  Search,
  Upload,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import {
  chunkArray,
  parseProductsCsvBuffer,
  type ParsedCsvResult,
} from "@/lib/csv-parser";
import { formatDateTimeBR } from "@/lib/transfer-utils";
import type { Product, ProductImport } from "@/types/database";

const BATCH_SIZE = 1500;

export default function CatalogoPage() {
  const { profile, isMaster } = useAuth();

  const [totalProductsDb, setTotalProductsDb] = useState<number | null>(null);
  const [imports, setImports] = useState<ProductImport[]>([]);

  // Upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedCsvResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Test lookup state
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);

  const loadStats = useCallback(async () => {
    const supabase = createClient();
    const [countRes, importsRes] = await Promise.all([
      supabase.from("products").select("*", { count: "exact", head: true }),
      supabase
        .from("product_imports")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    if (typeof countRes.count === "number") {
      setTotalProductsDb(countRes.count);
    }
    if (importsRes.data) {
      setImports(importsRes.data as ProductImport[]);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  async function handleFileSelect(file: File | null) {
    setError(null);
    setSuccessMsg(null);
    setParsed(null);
    setSelectedFile(file);

    if (!file) return;

    setParsing(true);
    try {
      const buffer = await file.arrayBuffer();
      const result = parseProductsCsvBuffer(buffer);
      setParsed(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível ler o arquivo CSV."
      );
    } finally {
      setParsing(false);
    }
  }

  async function handleImportConfirm() {
    if (!parsed || !selectedFile) return;

    setUploading(true);
    setError(null);
    setSuccessMsg(null);
    const total = parsed.products.length;
    setProgress({ current: 0, total });

    try {
      const supabase = createClient();
      const chunks = chunkArray(parsed.products, BATCH_SIZE);
      let processed = 0;

      for (const batch of chunks) {
        const nowIso = new Date().toISOString();
        const payload = batch.map((p) => ({
          codigo: p.codigo,
          descricao: p.descricao,
          emb: p.emb ?? "",
          ncm: p.ncm ?? "",
          updated_at: nowIso,
        }));

        const { error: upsertErr } = await supabase
          .from("products")
          .upsert(payload, { onConflict: "codigo" });

        if (upsertErr) {
          throw new Error(
            `Falha ao importar lote (${processed}/${total}): ${upsertErr.message}`
          );
        }

        processed += batch.length;
        setProgress({ current: processed, total });
      }

      await supabase.from("product_imports").insert({
        filename: selectedFile.name,
        total_rows: parsed.totalRows,
        unique_products: parsed.uniqueCount,
        encoding_detected: parsed.encodingDetected,
        delimiter_detected: parsed.delimiterDetected,
        imported_by: profile?.id ?? null,
        imported_by_email: profile?.email ?? "",
      });

      setSuccessMsg(
        `${parsed.uniqueCount.toLocaleString("pt-BR")} produtos importados/atualizados com sucesso!`
      );
      setParsed(null);
      setSelectedFile(null);
      await loadStats();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro durante a importação CSV."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleTestSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;
    setSearching(true);
    try {
      const supabase = createClient();
      const isNum = /^\d+$/.test(q);
      const { data } = isNum
        ? await supabase
            .from("products")
            .select("*")
            .or(`codigo.eq.${q},codigo.like.${q}%`)
            .limit(15)
        : await supabase
            .from("products")
            .select("*")
            .ilike("descricao", `%${q}%`)
            .limit(15);

      setSearchResults((data ?? []) as Product[]);
    } finally {
      setSearching(false);
    }
  }

  if (!isMaster) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Apenas o usuário <strong>Master</strong> pode atualizar o catálogo CSV.{" "}
        <Link href="/" className="font-semibold underline">
          Voltar ao painel
        </Link>
      </div>
    );
  }

  const pct =
    progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Catálogo de Produtos (Upload CSV)
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          Suba o arquivo <code>saldo-estoque-*.csv</code> sempre que quiser
          atualizar os códigos e descrições puxados automaticamente nas
          transferências.
        </p>
      </div>

      {/* Estatística Atual */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Database className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">
              Produtos cadastrados no sistema
            </p>
            <p className="text-2xl font-extrabold text-slate-900">
              {totalProductsDb === null
                ? "—"
                : totalProductsDb.toLocaleString("pt-BR")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
            <FileSpreadsheet className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500">
              Última importação
            </p>
            <p className="truncate text-sm font-bold text-slate-900">
              {imports[0] ? imports[0].filename : "Nenhuma importação ainda"}
            </p>
            {imports[0] && (
              <p className="text-xs text-slate-500">
                {formatDateTimeBR(imports[0].created_at)} •{" "}
                {imports[0].unique_products.toLocaleString("pt-BR")} produtos
              </p>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Área de Upload CSV */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center transition hover:border-slate-400 hover:bg-slate-50">
          <Upload className="h-9 w-9 text-slate-400" />
          <p className="mt-3 text-sm font-bold text-slate-900">
            Clique para selecionar o arquivo CSV de produtos
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Compatível com <code>saldo-estoque-*.csv</code> (detecção automática
            de ISO-8859-1/UTF-8 e separador <code>;</code> ou <code>,</code>)
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={uploading || parsing}
            onChange={(e) =>
              void handleFileSelect(e.target.files?.[0] ?? null)
            }
            className="hidden"
          />
        </label>

        {parsing && (
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin" />
            Lendo e validando arquivo CSV...
          </div>
        )}

        {parsed && (
          <div className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Arquivo pronto: {selectedFile?.name}
                </p>
                <p className="text-xs text-slate-600">
                  <strong>
                    {parsed.uniqueCount.toLocaleString("pt-BR")}
                  </strong>{" "}
                  produtos únicos • Codificação:{" "}
                  <code>{parsed.encodingDetected}</code> • Separador:{" "}
                  <code>{parsed.delimiterDetected}</code> • Colunas:{" "}
                  <code>{parsed.codeColumn}</code> /{" "}
                  <code>{parsed.descriptionColumn}</code>
                </p>
              </div>

              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleImportConfirm()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Importando ({pct}%)...
                  </>
                ) : (
                  "Confirmar e Atualizar Catálogo"
                )}
              </button>
            </div>

            {uploading && (
              <div className="space-y-1.5">
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-right text-xs font-semibold text-slate-600">
                  {progress.current.toLocaleString("pt-BR")} /{" "}
                  {progress.total.toLocaleString("pt-BR")} produtos ({pct}%)
                </p>
              </div>
            )}

            {/* Prévia das 5 primeiras linhas */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-3 py-2">Código</th>
                    <th className="px-3 py-2">Descrição</th>
                    <th className="px-3 py-2">EMB</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsed.products.slice(0, 5).map((p) => (
                    <tr key={p.codigo}>
                      <td className="px-3 py-2 font-mono font-bold">
                        {p.codigo}
                      </td>
                      <td className="px-3 py-2">{p.descricao}</td>
                      <td className="px-3 py-2 text-slate-500">{p.emb}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Consulta rápida de teste no catálogo */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900">
          Consultar Catálogo Atual
        </h2>
        <form onSubmit={handleTestSearch} className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Digite um código (ex: 90363) ou parte da descrição..."
              className="h-11 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white"
          >
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Buscar"
            )}
          </button>
        </form>

        {searchResults.length > 0 && (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-3 py-2">Código</th>
                  <th className="px-3 py-2">Descrição</th>
                  <th className="px-3 py-2">EMB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchResults.map((p) => (
                  <tr key={p.codigo}>
                    <td className="px-3 py-2 font-mono font-bold text-slate-900">
                      {p.codigo}
                    </td>
                    <td className="px-3 py-2 text-slate-800">{p.descricao}</td>
                    <td className="px-3 py-2 text-slate-500">{p.emb}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Histórico de Importações */}
      {imports.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Histórico de Importações
          </h2>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {imports.map((imp) => (
              <li
                key={imp.id}
                className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-bold text-slate-900">{imp.filename}</p>
                  <p className="text-slate-500">
                    {imp.unique_products.toLocaleString("pt-BR")} produtos •{" "}
                    {imp.encoding_detected} ({imp.delimiter_detected}) • por{" "}
                    {imp.imported_by_email || "Master"}
                  </p>
                </div>
                <span className="text-slate-400">
                  {formatDateTimeBR(imp.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
