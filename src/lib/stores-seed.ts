import type { StoreTipo } from "@/types/database";

export interface StoreSeed {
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
}

export const INITIAL_STORES: StoreSeed[] = [
  {
    sigla: "ITA",
    nome_exibicao: "Loja ITA",
    tipo: "loja",
    bpcs: "17110",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0001-37",
    ie: "371.141.063.117",
    logradouro: "R. Dr. Campos Salles, 710 - Centro, Itapetininga - SP, 18200-005",
    telefone: "(15) 99801-4596",
    lucs: "",
  },
  {
    sigla: "SHO",
    nome_exibicao: "Loja SHO",
    tipo: "loja",
    bpcs: "16945",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0017-02",
    ie: "371.141.027.113",
    logradouro: "R. Dr. Coutinho, 733 - Centro, Itapetininga - SP, 18200-358",
    telefone: "(15) 99803-1431",
    lucs: "57/58",
  },
  {
    sigla: "PAB",
    nome_exibicao: "PAB COFESA",
    tipo: "loja",
    bpcs: "17760",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0023-42",
    ie: "371.150.267.113",
    logradouro:
      "R. José de Almeida Carvalho, 1000 - Vila Leonor, Itapetininga - SP, 18213-145",
    telefone: "(15) 99769-0914",
    lucs: "",
  },
  {
    sigla: "IVA",
    nome_exibicao: "Loja IVA",
    tipo: "loja",
    bpcs: "16881",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0022-61",
    ie: "372.102.595.111",
    logradouro: "Cal. Dr. Pinheiro, 396 - Centro, Itapeva - SP, 18400-005",
    telefone: "(15) 99830-2254",
    lucs: "",
  },
  {
    sigla: "IRE",
    nome_exibicao: "Loja IRE",
    tipo: "loja",
    bpcs: "5317",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0007-22",
    ie: "380.028.790.112",
    logradouro: "R. São Pedro, 1392 - Centro, Itararé - SP, 18460-009",
    telefone: "(15) 99830-3364",
    lucs: "",
  },
  {
    sigla: "MAX",
    nome_exibicao: "Loja MAX",
    tipo: "loja",
    bpcs: "12690",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0015-32",
    ie: "372.001.006.112",
    logradouro:
      "Av. Paulina de Morais, 926 - Jardim Maringá, Itapeva - SP, 18407-110",
    telefone: "(15) 99838-2469",
    lucs: "",
  },
  {
    sigla: "COB",
    nome_exibicao: "Loja COB",
    tipo: "loja",
    bpcs: "16946",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0020-08",
    ie: "251.047.664.117",
    logradouro:
      "R. Floriano Peixoto, 800 - Centro, Capão Bonito - SP, 18300-250",
    telefone: "(15) 99811-8259",
    lucs: "",
  },
  {
    sigla: "API",
    nome_exibicao: "Loja API",
    tipo: "loja",
    bpcs: "16874",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0018-85",
    ie: "176.027.842.113",
    logradouro:
      "R. Dr. Gabriel Ribeiro dos Santos, 85 - Centro, Apiaí - SP, 18320-025",
    telefone: "(15) 99769-1732",
    lucs: "",
  },
  {
    sigla: "ANG",
    nome_exibicao: "Loja ANG",
    tipo: "loja",
    bpcs: "16949",
    razao_social: "KORINTHOS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "65.880.791/0021-80",
    ie: "171.025.131.119",
    logradouro:
      "R. Ten. José Marcos de Albuquerque, 181 - Centro, Angatuba - SP, 18240-057",
    telefone: "(15) 99812-3831",
    lucs: "",
  },
  {
    sigla: "ER ITA",
    nome_exibicao: "ER ITA",
    tipo: "er",
    bpcs: "13259",
    razao_social: "PARIS COMÉRCIO DE PRODUTOS DE BELEZA LTDA.",
    cnpj: "97.551.610/0001-15",
    ie: "371.108.242.110",
    logradouro:
      "R. João Adolfo, 1567 - Vila Judith - Itapetininga - SP, 18200-353 - Anexos os números 1565 e 1595.",
    telefone: "(15) 3373-1725",
    lucs: "",
  },
  {
    sigla: "ER IVA",
    nome_exibicao: "ER IVA",
    tipo: "er",
    bpcs: "18967",
    razao_social: "PARIS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "97.551.610/0002-04",
    ie: "372.188.417.113",
    logradouro:
      "Rua Gastão Vidigal, 110, Jardim Maringá, Itapeva - SP - CEP 18407-170",
    telefone: "(15) 3522-1786",
    lucs: "",
  },
  {
    sigla: "ER COB",
    nome_exibicao: "ER COB",
    tipo: "er",
    bpcs: "23446",
    razao_social: "PARIS COMÉRCIO DE PRODUTOS DE BELEZA LTDA",
    cnpj: "97.551.610/0003-87",
    ie: "251.144.127.111",
    logradouro:
      "R. Floriano Peixoto, 319 - Centro, Capão Bonito - SP, 18300-250",
    telefone: "",
    lucs: "",
  },
];
