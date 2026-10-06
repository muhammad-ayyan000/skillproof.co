-- ============================================================================
-- SkillProof Public Proof Profile Migration
-- File: supabase/migration_public_proof_profile.sql
-- ============================================================================
-- PURPOSE:
-- 1. Idempotently add `is_public` (DEFAULT false) to public.profiles.
-- 2. Create secure Projection View `public.public_profiles` with security_invoker = true
--    exposing ONLY:
--    - username
--    - full_name
--    - headline
--    - bio
--    - is_public
-- 3. Explicitly exclude sensitive columns (email, user_id, id, created_at, updated_at).
-- 4. Preserve existing strict owner-only RLS policies on public.profiles,
--    public.skills, and public.assessment_attempts.
-- ============================================================================

-- 1. Safely add is_public column to public.profiles (Default: false)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false;

-- 2. Create or Replace Secure Projection View for Public Profiles with security_invoker = true
-- Exposes strictly non-sensitive fields for profiles where is_public is true.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_invoker = true) AS
SELECT
  username,
  full_name,
  headline,
  bio,
  is_public
FROM public.profiles
WHERE is_public = true AND username IS NOT NULL;

-- 3. Grant SELECT on public.public_profiles to anon and authenticated
GRANT SELECT ON TABLE public.public_profiles TO anon, authenticated, service_role;

-- 4. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
