-- ============================================================================
-- SkillProof × GiveGigs Integration — Phase 1: Database Foundation
-- File: supabase/migration_givegigs_phase1.sql
-- ============================================================================
-- PURPOSE:
-- 1. Profile Consent: Add `givegigs_opt_in` (BOOLEAN NOT NULL DEFAULT false) to public.profiles.
--    - Requires explicit worker consent before profile data can be shared with GiveGigs.
--    - Existing and new users default to false.
-- 2. Partner API Key Foundation: Create `public.partner_api_keys` table.
--    - Stores SHA-256 hashes of API keys only (never plaintext).
--    - Enforces 64-character hexadecimal check constraint on key_hash FORMAT.
--      NOTE: This constraint validates formatting only; actual SHA-256 hashing
--      must be performed by trusted backend application code in future API work.
--    - RLS enabled; access strictly restricted to trusted service_role operations.
--    - Least-privilege grants: service_role has SELECT, INSERT, UPDATE only (no DELETE/TRUNCATE).
--    - Public, anon, and authenticated users have zero read/write access.
-- 3. Case-Insensitive Username Lookup Index:
--    - Index on `LOWER(username)` for future B2B partner endpoints and RPCs.
--    - Note: key_hash already carries a UNIQUE constraint (and inherent B-tree index);
--      redundant partial indexes have been intentionally omitted.
-- NOTE ON PERMISSIONS & VIEWS:
-- - Existing public profile permissions (including anonymous SELECT on base profiles
--   used by lib/actions/proof.ts) and pre-existing views (public.public_profiles)
--   are strictly PRESERVED and untouched in this migration.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. PROFILE CONSENT COLUMN
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS givegigs_opt_in BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.givegigs_opt_in IS
  'Explicit user opt-in consent for sharing verified SkillProof credentials with GiveGigs partner API. Defaults to false.';

-- ============================================================================
-- 2. PARTNER API KEY TABLE & SECURITY
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.partner_api_keys (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_name TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE,
  revoked_at TIMESTAMP WITH TIME ZONE,
  last_used_at TIMESTAMP WITH TIME ZONE,
  CONSTRAINT partner_api_keys_key_hash_format_check
    CHECK (length(key_hash) = 64 AND key_hash ~ '^[a-fA-F0-9]{64}$')
);

COMMENT ON TABLE public.partner_api_keys IS
  'Authentication credentials for authorized B2B partner integrations (e.g. GiveGigs). Stores SHA-256 hashes only.';

COMMENT ON COLUMN public.partner_api_keys.key_hash IS
  'Hexadecimal SHA-256 digest format (64 hex characters) of the partner API key. '
  'NOTE: This database constraint validates digest FORMAT only; it does not prove '
  'that the value was generated using SHA-256. Cryptographically secure hashing '
  'must be enforced by trusted server-side application logic before persistence.';

-- Enable Row Level Security (RLS)
ALTER TABLE public.partner_api_keys ENABLE ROW LEVEL SECURITY;

-- Defense-in-depth: Revoke all public, anon, and authenticated permissions
REVOKE ALL ON TABLE public.partner_api_keys FROM PUBLIC, anon, authenticated;

-- Grant least-privilege access strictly to service_role for backend authentication verification
GRANT SELECT, INSERT, UPDATE ON TABLE public.partner_api_keys TO service_role;

-- ============================================================================
-- 3. PERFORMANCE & LOOKUP INDEXES
-- ============================================================================

-- Fast case-insensitive username lookups (supports partner queries and future RPCs)
-- NOTE (Non-blocking performance caveat): PostgREST's `.ilike("username", pattern)`
-- in lib/actions/proof.ts compiles to `username ILIKE pattern`. PostgreSQL's query
-- planner does not automatically map `username ILIKE ...` to a B-tree index on `LOWER(username)`.
-- Therefore, existing .ilike() queries will not utilize this index without explicit
-- `LOWER(username) = ...` expressions or pg_trgm GIN indexing. This index is retained
-- to support future partner API endpoints and RPC lookups that query by LOWER(username).
CREATE INDEX IF NOT EXISTS idx_profiles_lower_username
  ON public.profiles (LOWER(username));

-- ============================================================================
-- 4. POSTGREST SCHEMA CACHE RELOAD
-- ============================================================================

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ============================================================================
-- ROLLBACK SCRIPT (DOWN MIGRATION)
-- ============================================================================
-- Rollback removes ONLY the database objects introduced by this migration.
-- Pre-existing views and table grants are NOT modified by this rollback.
/*
-- 1. Drop index introduced by this migration
DROP INDEX IF EXISTS public.idx_profiles_lower_username;

-- 2. Drop partner_api_keys table introduced by this migration
-- ⚠️  WARNING: Dropping this table PERMANENTLY deletes all stored partner API key
--    records (key hashes, partner names, timestamps). This is irreversible.
--    Only proceed after confirming that all recorded API key hashes are no longer
--    needed and that no active partner integrations rely on them.
DROP TABLE IF EXISTS public.partner_api_keys;

-- 3. Drop givegigs_opt_in column introduced by this migration
ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS givegigs_opt_in;

NOTIFY pgrst, 'reload schema';
*/
