-- ============================================================================
-- MIGRAÇÃO 002: Permitir substituição de produto pela Loja Origem
-- Cole e execute este pequeno script no SQL Editor do Supabase.
-- Seguro para re-executar (idempotente).
-- ============================================================================

ALTER TABLE public.transfer_items
  ADD COLUMN IF NOT EXISTS substituted_product_codigo TEXT,
  ADD COLUMN IF NOT EXISTS substituted_product_descricao TEXT;

ALTER TABLE public.transfer_item_logs
  DROP CONSTRAINT IF EXISTS transfer_item_logs_acao_check;

ALTER TABLE public.transfer_item_logs
  ADD CONSTRAINT transfer_item_logs_acao_check
  CHECK (
    acao IN (
      'alterou_qtd',
      'zerou_item',
      'restaurou_item',
      'status_alterado',
      'substituiu_produto',
      'removeu_substituicao'
    )
  );
