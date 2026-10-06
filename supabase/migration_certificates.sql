-- ============================================================================
-- SkillProof Phase 1: Certificate Database Foundation
-- File: supabase/migration_certificates.sql
-- ============================================================================
-- PURPOSE:
-- 1. Create a production-grade, tamper-resistant `public.certificates` table.
-- 2. Automatically generate unique, collision-safe certificate IDs: SP-YYYY-XXXXXXXX.
-- 3. Enforce strict score check constraints (0 - 100).
-- 4. Guarantee idempotency per skill: UNIQUE(user_id, skill_id) prevents duplicate active certificates.
-- 5. Strict RLS and Grants:
--    - Authenticated users can SELECT only their own certificates (auth.uid() = user_id).
--    - No INSERT / UPDATE / DELETE capabilities for authenticated or anon users.
--    - No public/anon access to the base table.
--    - Administrative / server actions operate via service_role.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION 1: CERTIFICATE NUMBER GENERATOR FUNCTION
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.generate_certificate_number()
RETURNS TEXT AS $$
BEGIN
  -- Format: SP-YYYY-XXXXXXXX (e.g. SP-2026-A7F39C21)
  RETURN 'SP-' || TO_CHAR(NOW(), 'YYYY') || '-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 8));
END;
$$ LANGUAGE plpgsql VOLATILE;

-- ----------------------------------------------------------------------------
-- SECTION 2: CREATE PUBLIC.CERTIFICATES TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_number TEXT UNIQUE NOT NULL DEFAULT public.generate_certificate_number(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE RESTRICT,
  attempt_id UUID NOT NULL REFERENCES public.assessment_attempts(id) ON DELETE RESTRICT,
  skill_name TEXT NOT NULL,
  category TEXT NOT NULL,
  final_score NUMERIC NOT NULL,
  mcq_score NUMERIC NOT NULL,
  project_score NUMERIC NOT NULL,
  project_title TEXT,
  project_description TEXT,
  project_url TEXT,
  evidence_type TEXT,
  issue_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_valid BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Constraints
  CONSTRAINT certificates_user_skill_unique UNIQUE (user_id, skill_id),
  CONSTRAINT certificates_final_score_check CHECK (final_score >= 0 AND final_score <= 100),
  CONSTRAINT certificates_mcq_score_check CHECK (mcq_score >= 0 AND mcq_score <= 100),
  CONSTRAINT certificates_project_score_check CHECK (project_score >= 0 AND project_score <= 100)
);

-- ----------------------------------------------------------------------------
-- SECTION 3: CERTIFICATE NUMBER ASSIGNMENT TRIGGER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_set_certificate_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.certificate_number IS NULL OR TRIM(NEW.certificate_number) = '' THEN
    NEW.certificate_number := public.generate_certificate_number();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_set_certificate_number ON public.certificates;
CREATE TRIGGER trigger_set_certificate_number
  BEFORE INSERT ON public.certificates
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_set_certificate_number();

-- ----------------------------------------------------------------------------
-- SECTION 4: INDEXES
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_certificates_user_id ON public.certificates(user_id);
CREATE INDEX IF NOT EXISTS idx_certificates_skill_id ON public.certificates(skill_id);
CREATE INDEX IF NOT EXISTS idx_certificates_attempt_id ON public.certificates(attempt_id);
CREATE INDEX IF NOT EXISTS idx_certificates_certificate_number ON public.certificates(certificate_number);
CREATE INDEX IF NOT EXISTS idx_certificates_is_valid ON public.certificates(is_valid);

-- ----------------------------------------------------------------------------
-- SECTION 5: ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

-- Clean up any existing policies
DROP POLICY IF EXISTS "Users can view own certificates" ON public.certificates;
DROP POLICY IF EXISTS "Authenticated users can insert certificates" ON public.certificates;
DROP POLICY IF EXISTS "Authenticated users can update certificates" ON public.certificates;
DROP POLICY IF EXISTS "Authenticated users can delete certificates" ON public.certificates;

-- Owner-only SELECT policy
CREATE POLICY "Users can view own certificates"
  ON public.certificates
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- SECTION 6: TABLE GRANTS
-- ----------------------------------------------------------------------------

-- Authenticated users can only read their own certificates via RLS
GRANT SELECT ON TABLE public.certificates TO authenticated;

-- Service role has full access for server-side issuance and management
GRANT ALL ON TABLE public.certificates TO service_role;

-- Anonymous users have NO direct table access to public.certificates
REVOKE ALL ON TABLE public.certificates FROM anon;

-- ----------------------------------------------------------------------------
-- SECTION 7: NOTIFY POSTGREST SCHEMA CACHE RELOAD
-- ----------------------------------------------------------------------------

NOTIFY pgrst, 'reload schema';
