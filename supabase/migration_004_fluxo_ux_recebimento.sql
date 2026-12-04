-- ============================================================================
-- MIGRAÇÃO 004: Novo Fluxo UX Simplificado + Coleta com Nome + Recebimento Loja Destino
-- Etapas: em_separacao -> aguardando_coleta -> enviado -> recebido
-- Cole e execute este arquivo inteiro no SQL Editor do Supabase.
-- Seguro para re-executar (idempotente).
-- ============================================================================

-- 1. Novas colunas de coleta e recebimento em public.transfers
ALTER TABLE public.transfers
  ADD COLUMN IF NOT EXISTS collected_by_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS received_by_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS received_notes TEXT DEFAULT '';

-- 2. Remover constraint antiga de status ANTES de converter os valores
ALTER TABLE public.transfers
  DROP CONSTRAINT IF EXISTS transfers_status_check;

-- 3. Migrar status antigos para as novas etapas simplificadas
UPDATE public.transfers
SET status = 'em_separacao'
WHERE status IN ('criado', 'separando');

UPDATE public.transfers
SET status = 'aguardando_coleta'
WHERE status = 'separado';

-- 4. Aplicar novo CHECK constraint e DEFAULT = 'em_separacao'
ALTER TABLE public.transfers
  ALTER COLUMN status SET DEFAULT 'em_separacao';

ALTER TABLE public.transfers
  ADD CONSTRAINT transfers_status_check
  CHECK (status IN ('rascunho', 'em_separacao', 'aguardando_coleta', 'enviado', 'recebido'));

-- Índice para a tela "Receber" da Loja Destino
CREATE INDEX IF NOT EXISTS idx_transfers_destination_status
  ON public.transfers (destination_store_id, status, order_date DESC);

-- 5. Atualizar guard de itens: Loja Origem só pode editar itens na etapa 'em_separacao'
CREATE OR REPLACE FUNCTION public.enforce_store_item_update_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status TEXT;
  v_origin UUID;
BEGIN
  IF NOT public.is_master() THEN
    SELECT status, origin_store_id
      INTO v_status, v_origin
      FROM public.transfers
     WHERE id = OLD.transfer_id;

    IF v_origin IS DISTINCT FROM public.current_store_id() THEN
      RAISE EXCEPTION 'Apenas a loja de origem pode editar itens da separação.';
    END IF;

    IF v_status <> 'em_separacao' THEN
      RAISE EXCEPTION 'Edições só são permitidas na etapa "Em separação". Volte para edição se precisar corrigir algo.';
    END IF;

    IF NEW.qtd_solicitada <> OLD.qtd_solicitada
      OR NEW.product_codigo <> OLD.product_codigo
      OR NEW.product_descricao <> OLD.product_descricao
      OR NEW.transfer_id <> OLD.transfer_id THEN
      RAISE EXCEPTION 'Usuário de loja não pode alterar código original, descrição original ou quantidade solicitada pelo Master.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 6. Atualizar guard de transferências: regras exatas para Loja Origem e Loja Destino
CREATE OR REPLACE FUNCTION public.enforce_store_transfer_update_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store_id UUID;
BEGIN
  IF NOT public.is_master() THEN
    v_store_id := public.current_store_id();

    IF NEW.origin_store_id <> OLD.origin_store_id
      OR NEW.destination_store_id <> OLD.destination_store_id
      OR NEW.order_date <> OLD.order_date
      OR NEW.numero <> OLD.numero
      OR NEW.status = 'rascunho' THEN
      RAISE EXCEPTION 'Usuário de loja não pode alterar origem, destino, data, número ou voltar para rascunho.';
    END IF;

    -- Caso 1: Loja Origem atuando na separação / aguardando coleta
    IF OLD.origin_store_id = v_store_id THEN
      IF OLD.status NOT IN ('em_separacao', 'aguardando_coleta') THEN
        RAISE EXCEPTION 'Transferência já enviada/recebida não pode mais ser alterada pela loja de origem.';
      END IF;
      IF NEW.status NOT IN ('em_separacao', 'aguardando_coleta', 'enviado') THEN
        RAISE EXCEPTION 'A loja de origem não pode marcar como recebido.';
      END IF;
      RETURN NEW;
    END IF;

    -- Caso 2: Loja Destino confirmando recebimento (enviado -> recebido)
    IF OLD.destination_store_id = v_store_id THEN
      IF OLD.status <> 'enviado' OR NEW.status <> 'recebido' THEN
        RAISE EXCEPTION 'A loja de destino só pode confirmar recebimento de transferências enviadas.';
      END IF;
      IF NEW.pedido_erp IS DISTINCT FROM OLD.pedido_erp
        OR NEW.collected_by_name IS DISTINCT FROM OLD.collected_by_name
        OR NEW.has_store_changes IS DISTINCT FROM OLD.has_store_changes THEN
        RAISE EXCEPTION 'A loja de destino não pode alterar dados da separação/coleta.';
      END IF;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Sem permissão para alterar esta transferência.';
  END IF;
  RETURN NEW;
END;
$$;

-- 7. Atualizar RLS para incluir Loja Destino (apenas quando status IN ('enviado', 'recebido'))

-- TRANSFERS
DROP POLICY IF EXISTS "transfers_select_master_or_origin" ON public.transfers;
DROP POLICY IF EXISTS "transfers_select_master_origin_or_destination" ON public.transfers;
CREATE POLICY "transfers_select_master_origin_or_destination" ON public.transfers
  FOR SELECT TO authenticated
  USING (
    public.is_master()
    OR (origin_store_id = public.current_store_id() AND status <> 'rascunho')
    OR (destination_store_id = public.current_store_id() AND status IN ('enviado', 'recebido'))
  );

DROP POLICY IF EXISTS "transfers_update_master_or_origin" ON public.transfers;
DROP POLICY IF EXISTS "transfers_update_master_origin_or_destination" ON public.transfers;
CREATE POLICY "transfers_update_master_origin_or_destination" ON public.transfers
  FOR UPDATE TO authenticated
  USING (
    public.is_master()
    OR (origin_store_id = public.current_store_id() AND status IN ('em_separacao', 'aguardando_coleta'))
    OR (destination_store_id = public.current_store_id() AND status = 'enviado')
  )
  WITH CHECK (
    public.is_master()
    OR (origin_store_id = public.current_store_id() AND status IN ('em_separacao', 'aguardando_coleta', 'enviado'))
    OR (destination_store_id = public.current_store_id() AND status = 'recebido')
  );

-- TRANSFER ITEMS
DROP POLICY IF EXISTS "transfer_items_select_master_or_origin" ON public.transfer_items;
DROP POLICY IF EXISTS "transfer_items_select_master_origin_or_destination" ON public.transfer_items;
CREATE POLICY "transfer_items_select_master_origin_or_destination" ON public.transfer_items
  FOR SELECT TO authenticated
  USING (
    public.is_master()
    OR EXISTS (
      SELECT 1 FROM public.transfers t
      WHERE t.id = transfer_id
        AND (
          (t.origin_store_id = public.current_store_id() AND t.status <> 'rascunho')
          OR (t.destination_store_id = public.current_store_id() AND t.status IN ('enviado', 'recebido'))
        )
    )
  );

DROP POLICY IF EXISTS "transfer_items_update_master_or_origin" ON public.transfer_items;
CREATE POLICY "transfer_items_update_master_or_origin" ON public.transfer_items
  FOR UPDATE TO authenticated
  USING (
    public.is_master()
    OR EXISTS (
      SELECT 1 FROM public.transfers t
      WHERE t.id = transfer_id
        AND t.origin_store_id = public.current_store_id()
        AND t.status = 'em_separacao'
    )
  )
  WITH CHECK (
    public.is_master()
    OR EXISTS (
      SELECT 1 FROM public.transfers t
      WHERE t.id = transfer_id
        AND t.origin_store_id = public.current_store_id()
        AND t.status = 'em_separacao'
    )
  );

-- TRANSFER ITEM LOGS
DROP POLICY IF EXISTS "logs_select_master_or_origin" ON public.transfer_item_logs;
DROP POLICY IF EXISTS "logs_select_master_origin_or_destination" ON public.transfer_item_logs;
CREATE POLICY "logs_select_master_origin_or_destination" ON public.transfer_item_logs
  FOR SELECT TO authenticated
  USING (
    public.is_master()
    OR EXISTS (
      SELECT 1 FROM public.transfers t
      WHERE t.id = transfer_id
        AND (
          t.origin_store_id = public.current_store_id()
          OR (t.destination_store_id = public.current_store_id() AND t.status IN ('enviado', 'recebido'))
        )
    )
  );

DROP POLICY IF EXISTS "logs_insert_master_or_origin" ON public.transfer_item_logs;
DROP POLICY IF EXISTS "logs_insert_master_origin_or_destination" ON public.transfer_item_logs;
CREATE POLICY "logs_insert_master_origin_or_destination" ON public.transfer_item_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_master()
    OR EXISTS (
      SELECT 1 FROM public.transfers t
      WHERE t.id = transfer_id
        AND (
          (t.origin_store_id = public.current_store_id() AND t.status <> 'rascunho')
          OR (t.destination_store_id = public.current_store_id() AND t.status IN ('enviado', 'recebido'))
        )
    )
  );
