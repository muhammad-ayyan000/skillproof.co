-- ============================================================================
-- SkillProof Requirement 9: Verification Evidence & Audit Trail
-- File: supabase/migration_verification_audit_trail.sql
-- ============================================================================
-- PURPOSE:
-- 1. Create append-only `public.verification_audit_events` table.
-- 2. Trace complete server-controlled trust chain:
--    IDENTITY VERIFIED -> ASSESSMENT ATTEMPT -> MCQ RESULT -> PROJECT PROOF ->
--    AI EVALUATION -> FINAL SCORE -> SKILL VERIFIED -> CERTIFICATE ISSUED
-- 3. Strict security & immutability:
--    - Authenticated users can SELECT only their own audit events (auth.uid() = user_id).
--    - NO direct INSERT / UPDATE / DELETE for authenticated or anonymous users.
--    - Only service_role can append audit event records.
--    - Never stores raw Persona PII, government IDs, selfies, biometrics, or secrets.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.verification_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  skill_id UUID REFERENCES public.skills(id) ON DELETE CASCADE,
  assessment_attempt_id UUID REFERENCES public.assessment_attempts(id) ON DELETE CASCADE,
  certificate_id UUID REFERENCES public.certificates(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata_safe JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_verification_audit_user_id ON public.verification_audit_events(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_audit_skill_id ON public.verification_audit_events(skill_id);
CREATE INDEX IF NOT EXISTS idx_verification_audit_attempt_id ON public.verification_audit_events(assessment_attempt_id);
CREATE INDEX IF NOT EXISTS idx_verification_audit_cert_id ON public.verification_audit_events(certificate_id);
CREATE INDEX IF NOT EXISTS idx_verification_audit_event_type ON public.verification_audit_events(event_type);
CREATE INDEX IF NOT EXISTS idx_verification_audit_event_at ON public.verification_audit_events(event_at);

-- Row Level Security (RLS)
ALTER TABLE public.verification_audit_events ENABLE ROW LEVEL SECURITY;

-- Clean up any existing policies
DROP POLICY IF EXISTS "Users can read own audit events" ON public.verification_audit_events;
DROP POLICY IF EXISTS "Authenticated users cannot insert audit events" ON public.verification_audit_events;
DROP POLICY IF EXISTS "Authenticated users cannot update audit events" ON public.verification_audit_events;
DROP POLICY IF EXISTS "Authenticated users cannot delete audit events" ON public.verification_audit_events;

-- Owner-only SELECT policy
CREATE POLICY "Users can read own audit events"
  ON public.verification_audit_events
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Permissions
GRANT SELECT ON TABLE public.verification_audit_events TO authenticated;
GRANT ALL ON TABLE public.verification_audit_events TO service_role;
REVOKE ALL ON TABLE public.verification_audit_events FROM anon;

NOTIFY pgrst, 'reload schema';
