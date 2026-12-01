import type { Product } from "@/types/database";

export interface ParsedCsvResult {
  products: Product[];
  totalRows: number;
  uniqueCount: number;
  encodingDetected: "UTF-8" | "ISO-8859-1";
  delimiterDetected: ";" | ",";
  headers: string[];
  codeColumn: string;
  descriptionColumn: string;
}

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function decodeCsvBuffer(buffer: ArrayBuffer): {
  text: string;
  encoding: "UTF-8" | "ISO-8859-1";
} {
  const bytes = new Uint8Array(buffer);
  try {
    const utf8 = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { text: utf8, encoding: "UTF-8" };
  } catch {
    const latin1 = new TextDecoder("iso-8859-1").decode(bytes);
    return { text: latin1, encoding: "ISO-8859-1" };
  }
}

export function detectDelimiter(headerLine: string): ";" | "," {
  const semicolons = (headerLine.match(/;/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  return semicolons >= commas ? ";" : ",";
}

export function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function findColumnIndex(normalizedHeaders: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const idx = normalizedHeaders.findIndex((h) => h === candidate);
    if (idx !== -1) return idx;
  }
  for (const candidate of candidates) {
    const idx = normalizedHeaders.findIndex((h) => h.includes(candidate));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseProductsCsvText(
  text: string,
  encodingDetected: "UTF-8" | "ISO-8859-1" = "UTF-8"
): ParsedCsvResult {
  const rawLines = text.split(/\r?\n/);
  const firstNonEmptyIdx = rawLines.findIndex((line) => line.trim().length > 0);
  if (firstNonEmptyIdx === -1) {
    throw new Error("O arquivo CSV está vazio.");
  }

  const headerLine = rawLines[firstNonEmptyIdx];
  const delimiterDetected = detectDelimiter(headerLine);
  const headers = splitCsvLine(headerLine, delimiterDetected).map((h) =>
    h.replace(/^\uFEFF/, "").trim()
  );
  const normalizedHeaders = headers.map(normalizeHeader);

  const codeIdx = findColumnIndex(normalizedHeaders, [
    "codigo",
    "cod",
    "cod.",
    "codigo produto",
    "sku",
    "code",
  ]);
  const descIdx = findColumnIndex(normalizedHeaders, [
    "descricao",
    "produto",
    "nome",
    "descricao produto",
    "description",
  ]);
  const embIdx = findColumnIndex(normalizedHeaders, ["emb", "embalagem", "un"]);
  const ncmIdx = findColumnIndex(normalizedHeaders, ["ncm"]);

  if (codeIdx === -1 || descIdx === -1) {
    throw new Error(
      `Cabeçalho inválido. Não encontrei colunas de Código e Descrição. Colunas lidas: ${headers.join(", ")}`
    );
  }

  const productMap = new Map<string, Product>();
  let totalRows = 0;

  for (let i = firstNonEmptyIdx + 1; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (!line || line.trim().length === 0) continue;
    totalRows += 1;

    const cols = splitCsvLine(line, delimiterDetected);
    const codigo = (cols[codeIdx] ?? "").trim();
    const descricao = (cols[descIdx] ?? "").trim();

    if (!codigo || !descricao) continue;

    productMap.set(codigo, {
      codigo,
      descricao,
      emb: embIdx !== -1 ? (cols[embIdx] ?? "").trim() : "",
      ncm: ncmIdx !== -1 ? (cols[ncmIdx] ?? "").trim() : "",
    });
  }

  const products = Array.from(productMap.values());
  if (products.length === 0) {
    throw new Error(
      "Nenhum produto válido (com código e descrição) foi encontrado no arquivo CSV."
    );
  }

  return {
    products,
    totalRows,
    uniqueCount: products.length,
    encodingDetected,
    delimiterDetected,
    headers,
    codeColumn: headers[codeIdx],
    descriptionColumn: headers[descIdx],
  };
}

export function parseProductsCsvBuffer(buffer: ArrayBuffer): ParsedCsvResult {
  const { text, encoding } = decodeCsvBuffer(buffer);
  return parseProductsCsvText(text, encoding);
}

export function chunkArray<T>(items: T[], chunkSize = 2000): T[][] {
  if (chunkSize <= 0) {
    throw new Error("chunkSize deve ser maior que zero.");
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}
