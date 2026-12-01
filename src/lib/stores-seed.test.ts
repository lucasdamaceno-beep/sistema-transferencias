import { describe, expect, it } from "vitest";
import { INITIAL_STORES } from "./stores-seed";

describe("stores-seed", () => {
  it("contem todas as 9 lojas e 3 ERs com siglas e BPCS unicos", () => {
    expect(INITIAL_STORES).toHaveLength(12);

    const lojas = INITIAL_STORES.filter((s) => s.tipo === "loja");
    const ers = INITIAL_STORES.filter((s) => s.tipo === "er");
    expect(lojas).toHaveLength(9);
    expect(ers).toHaveLength(3);

    const siglas = new Set(INITIAL_STORES.map((s) => s.sigla));
    const bpcs = new Set(INITIAL_STORES.map((s) => s.bpcs));
    expect(siglas.size).toBe(12);
    expect(bpcs.size).toBe(12);

    const sho = INITIAL_STORES.find((s) => s.sigla === "SHO");
    expect(sho?.lucs).toBe("57/58");

    const pab = INITIAL_STORES.find((s) => s.sigla === "PAB");
    expect(pab?.nome_exibicao).toBe("PAB COFESA");
    expect(pab?.bpcs).toBe("17760");
  });
});
