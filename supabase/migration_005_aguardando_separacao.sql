-- ============================================================================
-- MIGRAÇÃO 005: Nova etapa inicial "Aguardando Separação" + Número da Nota em Aguardando Coleta
-- Etapas: aguardando_separacao -> em_separacao -> aguardando_coleta -> enviado -> recebido
-- Cole e execute este script no SQL Editor do Supabase (idempotente).
-- ============================================================================

-- 1. Atualizar constraint e default de status
ALTER TABLE public.transfers
  DROP CONSTRAINT IF EXISTS transfers_status_check;

ALTER TABLE public.transfers
  ALTER COLUMN status SET DEFAULT 'aguardando_separacao';

ALTER TABLE public.transfers
  ADD CONSTRAINT transfers_status_check
  CHECK (
    status IN (
      'rascunho',
      'aguardando_separacao',
      'em_separacao',
      'aguardando_coleta',
      'enviado',
      'recebido'
    )
  );

-- 2. Atualizar trigger guard de transferências para incluir aguardando_separacao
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

    -- Loja Origem: pode iniciar separação, finalizar, voltar para edição, salvar Número da Nota e sinalizar coletado
    IF OLD.origin_store_id = v_store_id THEN
      IF OLD.status NOT IN ('aguardando_separacao', 'em_separacao', 'aguardando_coleta') THEN
        RAISE EXCEPTION 'Transferência já enviada/recebida não pode mais ser alterada pela loja de origem.';
      END IF;
      IF NEW.status NOT IN ('aguardando_separacao', 'em_separacao', 'aguardando_coleta', 'enviado') THEN
        RAISE EXCEPTION 'A loja de origem não pode marcar como recebido.';
      END IF;
      RETURN NEW;
    END IF;

    -- Loja Destino: confirma recebimento (enviado -> recebido)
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

-- 3. Atualizar RLS de UPDATE em public.transfers
DROP POLICY IF EXISTS "transfers_update_master_origin_or_destination" ON public.transfers;
CREATE POLICY "transfers_update_master_origin_or_destination" ON public.transfers
  FOR UPDATE TO authenticated
  USING (
    public.is_master()
    OR (origin_store_id = public.current_store_id() AND status IN ('aguardando_separacao', 'em_separacao', 'aguardando_coleta'))
    OR (destination_store_id = public.current_store_id() AND status = 'enviado')
  )
  WITH CHECK (
    public.is_master()
    OR (origin_store_id = public.current_store_id() AND status IN ('aguardando_separacao', 'em_separacao', 'aguardando_coleta', 'enviado'))
    OR (destination_store_id = public.current_store_id() AND status = 'recebido')
  );
