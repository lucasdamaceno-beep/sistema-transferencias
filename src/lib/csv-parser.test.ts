import { describe, expect, it } from "vitest";
import {
  chunkArray,
  decodeCsvBuffer,
  parseProductsCsvBuffer,
  parseProductsCsvText,
} from "./csv-parser";

describe("csv-parser", () => {
  it("detecta ISO-8859-1 (latin-1) e delimitador ponto e virgula no formato real do ERP", () => {
    // Byte 0xe7 = ç, 0xe3 = ã, 0xed = í, 0xe1 = á (como no saldo-estoque-01-12-2026.csv)
    const header =
      "Quebra 1;Quebra 2;Codigo;Descri\u00e7\u00e3o;EMB;NCM;Estoque\r\n";
    const row1 =
      "Loja: 17110 - KORINTHOS;;90363;QDB BASE LIQ INSTAMATTE 330OF V2 30ml;UND;33049990;4,00\r\n";
    const row2 =
      "Loja: 17110 - KORINTHOS;;94321;CBEM DES COL BDY SPLSH CER/LIVR V3 200ml;UND;33030020;0,00\r\n";
    const raw = header + row1 + row2;
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) {
      bytes[i] = raw.charCodeAt(i);
    }

    const decoded = decodeCsvBuffer(bytes.buffer);
    expect(decoded.encoding).toBe("ISO-8859-1");

    const parsed = parseProductsCsvBuffer(bytes.buffer);
    expect(parsed.encodingDetected).toBe("ISO-8859-1");
    expect(parsed.delimiterDetected).toBe(";");
    expect(parsed.codeColumn).toBe("Codigo");
    expect(parsed.descriptionColumn).toBe("Descrição");
    expect(parsed.uniqueCount).toBe(2);
    expect(parsed.products[0]).toEqual({
      codigo: "90363",
      descricao: "QDB BASE LIQ INSTAMATTE 330OF V2 30ml",
      emb: "UND",
      ncm: "33049990",
    });
  });

  it("suporta UTF-8 com virgula e deduplica codigos repetidos mantendo o ultimo", () => {
    const csv = [
      "Código,Produto",
      "52898,ARBO DES COL PURO 100ml",
      '89366,"NSPA DES COL, ROSAS 200ml"',
      "52898,ARBO DES COL PURO 100ml ATUALIZADO",
      ",LINHA SEM CODIGO",
    ].join("\n");

    const parsed = parseProductsCsvText(csv, "UTF-8");
    expect(parsed.delimiterDetected).toBe(",");
    expect(parsed.totalRows).toBe(4);
    expect(parsed.uniqueCount).toBe(2);
    expect(parsed.products.find((p) => p.codigo === "52898")?.descricao).toBe(
      "ARBO DES COL PURO 100ml ATUALIZADO"
    );
    expect(parsed.products.find((p) => p.codigo === "89366")?.descricao).toBe(
      "NSPA DES COL, ROSAS 200ml"
    );
  });

  it("falha com mensagem clara quando cabecalho nao possui codigo ou descricao", () => {
    expect(() => parseProductsCsvText("ColA;ColB\n1;2")).toThrow(
      /Cabeçalho inválido/
    );
  });

  it("divide lotes corretamente para upload progressivo", () => {
    const chunks = chunkArray([1, 2, 3, 4, 5], 2);
    expect(chunks).toEqual([[1, 2], [3, 4], [5]]);
  });
});
