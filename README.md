# Sistema Web de Transferências • Lojas & ERs

Sistema web responsivo (desktop e celular) para gerenciar transferências de produtos entre **Lojas (Korinthos)** e **ERs / Espaços do Revendedor (Paris)**, com:

- **Catálogo de produtos via CSV** (compatível com `saldo-estoque-*.csv` de ~93 mil produtos, detecção automática `ISO-8859-1` / `UTF-8` e separador `;` ou `,`).
- **Lançamento rápido pelo Master** por Loja Origem + Data para múltiplos destinos na mesma tela, gerando automaticamente **1 romaneio numerado por destino**.
- **Fluxo de status completo:** `Criado` → `Separando` → `Separado` → `Enviado`, com registro de horários e selo independente **"Alterado pela loja"** sempre visível para o Master.
- **Uso no celular/tablet:** layout mobile-first com navegação inferior, cards táteis grandes (`[-]`/`[+]`), checkbox de conferência no estoque e barra fixa de ações.
- **Impressão térmica Bematech MP-TH (bobina 30m × 80mm):** romaneio individual ou em lote com quebra de página automática entre caixas.
- **Hospedagem 100% gratuita:** **Vercel** (frontend/backend Next.js) + **Supabase** (PostgreSQL + Login + Realtime).

---

## 1. Configurar o Banco Gratuito no Supabase

1. Acesse [https://supabase.com](https://supabase.com) e crie uma conta gratuita + um novo projeto (ex.: `transferencias-lojas`).
2. No menu lateral do Supabase, clique em **SQL Editor** → **New query**.
3. Copie todo o conteúdo do arquivo [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   - Isso cria todas as tabelas, índices, políticas de segurança (RLS), Realtime e já cadastra automaticamente as **12 unidades** (`ITA`, `SHO`, `PAB`, `IVA`, `IRE`, `MAX`, `COB`, `API`, `ANG`, `ER ITA`, `ER IVA`, `ER COB`).

### Criar o primeiro usuário Master
1. No Supabase, vá em **Authentication → Users → Add user → Create new user**.
2. Digite o e-mail e a senha do Master (marque **Auto Confirm User**).
3. Copie o **User UID** criado e rode o SQL abaixo no **SQL Editor**:

```sql
INSERT INTO public.profiles (id, email, nome, role, store_id)
VALUES (
  'COLE-AQUI-O-UUID-DO-USUARIO',
  'master@suaempresa.com.br',
  'Usuário Master',
  'master',
  NULL
)
ON CONFLICT (id) DO UPDATE SET role = 'master', store_id = NULL;
```

> Depois de entrar com o usuário Master no sistema, você poderá criar os logins de todas as 12 lojas/ERs diretamente pela tela **Usuários** (desde que `SUPABASE_SERVICE_ROLE_KEY` esteja configurada na Vercel/`.env.local`).

---

## 2. Rodar Localmente no Computador

1. Copie `.env.local.example` para `.env.local` e preencha com as chaves do Supabase (**Project Settings → API**):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(opcional, usada apenas no servidor para criar contas pela tela Usuários)*
2. Instale e rode:

```bash
npm install
npm run dev
```

3. Abra `http://localhost:3000`, faça login como **Master**, vá em **Catálogo CSV** e suba o arquivo `saldo-estoque-01-12-2026.csv`.

---

## 3. Publicar Gratuitamente na Vercel

1. Suba a pasta `sistema-transferencias` para um repositório privado no GitHub.
2. Acesse [https://vercel.com](https://vercel.com) → **Add New Project** → importe o repositório.
3. Em **Environment Variables**, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(opcional)*
4. Clique em **Deploy**. Em ~1 minuto o sistema estará online com HTTPS gratuito, acessível tanto nos computadores das lojas quanto nos celulares.

---

## 4. Configurar a Impressora Bematech MP-TH (Bobina 30m × 80mm)

1. Instale o driver oficial da Bematech MP-4200 TH / MP-TH no Windows (em Modo Spooler).
2. Ao clicar em **Imprimir Romaneio (80mm)** no Chrome ou Edge:
   - **Destino:** selecione sua impressora **Bematech**
   - **Tamanho do papel:** `80mm x 3276mm` (ou `80mm Contínuo / Roll 80mm`)
   - **Margens:** `Nenhuma`
   - **Escala:** `Padrão (100%)`
   - **Opções:** **desmarque** `Cabeçalhos e rodapés` e **marque** `Gráficos de segundo plano` (para imprimir a faixa preta de destaque do `PARA:`).

---

## Comandos de Desenvolvimento

```bash
npm run test       # Testes unitários (Vitest)
npm run typecheck  # Checagem TypeScript
npm run lint       # Lint ESLint
npm run build      # Build de produção Next.js
```
