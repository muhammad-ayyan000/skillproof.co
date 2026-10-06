-- =============================================================================
-- Migration: Add 'dribbble' to connected_accounts and provider_evidence provider CHECK constraints
-- Run this in your Supabase Dashboard -> SQL Editor
-- =============================================================================

ALTER TABLE public.connected_accounts 
  DROP CONSTRAINT IF EXISTS connected_accounts_provider_check;

ALTER TABLE public.connected_accounts 
  ADD CONSTRAINT connected_accounts_provider_check 
  CHECK (provider IN ('github', 'linkedin', 'behance', 'dribbble', 'reddit', 'vercel'));

ALTER TABLE public.provider_evidence 
  DROP CONSTRAINT IF EXISTS provider_evidence_provider_check;

ALTER TABLE public.provider_evidence 
  ADD CONSTRAINT provider_evidence_provider_check 
  CHECK (provider IN ('github', 'linkedin', 'behance', 'dribbble', 'reddit', 'vercel'));
