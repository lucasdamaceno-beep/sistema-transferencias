-- ============================================================================
-- MIGRAÇÃO 003: Rascunhos Unificados (Multi-Origem por Abas)
-- Cole e execute este script no SQL Editor do Supabase.
-- Seguro para re-executar (idempotente).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.transfer_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_date DATE NOT NULL,
  observacao_master TEXT DEFAULT '',
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_email TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transfer_drafts_updated
  ON public.transfer_drafts (updated_at DESC);

DROP TRIGGER IF EXISTS trg_transfer_drafts_updated_at ON public.transfer_drafts;
CREATE TRIGGER trg_transfer_drafts_updated_at
  BEFORE UPDATE ON public.transfer_drafts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.transfer_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "transfer_drafts_master_only" ON public.transfer_drafts;
CREATE POLICY "transfer_drafts_master_only" ON public.transfer_drafts
  FOR ALL TO authenticated
  USING (public.is_master())
  WITH CHECK (public.is_master());
