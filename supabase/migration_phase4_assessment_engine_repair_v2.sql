-- ============================================================================
-- SkillProof Phase 4: Assessment Engine Repair & Schema Synchronization (v2)
-- Migration File: supabase/migration_phase4_assessment_engine_repair_v2.sql
-- ============================================================================
-- PURPOSE:
-- 1. Idempotently upgrade live `public.assessments` table from legacy Phase 1/2
--    schema to full Phase 4 specifications without dropping tables or columns.
-- 2. Preserve legacy columns: skill_id, difficulty, assessment_type, 
--    time_limit_seconds, version.
-- 3. Safely populate missing `skill_name` from existing `public.skills` relation.
-- 4. Derive `duration_minutes` from `time_limit_seconds` where available.
-- 5. Preserve `passing_score` (numeric) without destructive type alteration.
-- 6. Idempotently create/upgrade `public.assessment_attempts` table.
-- 7. Enforce RLS catalog security: restrict INSERT/UPDATE/DELETE on assessments
--    to service_role/admins only.
-- 8. Establish safe, defensive foreign key constraints, indexes, and triggers.
-- 9. Reload PostgREST schema cache.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION 1: COMMON TRIGGER FUNCTION
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- SECTION 2: REPAIR PUBLIC.ASSESSMENTS TABLE
-- ----------------------------------------------------------------------------

-- Ensure table exists
CREATE TABLE IF NOT EXISTS public.assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safely add missing Phase 4 columns without dropping or modifying legacy columns
-- Legacy columns preserved: skill_id, difficulty, assessment_type, time_limit_seconds, version
-- Existing columns preserved as-is: title, description, passing_score (numeric), is_active, created_at
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS skill_name TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Technical Competency',
  ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT 'Untitled Assessment',
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS competency_blueprint JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS passing_score NUMERIC NOT NULL DEFAULT 70,
  ADD COLUMN IF NOT EXISTS min_critical_competency_score INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS cooldown_hours INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS difficulty_distribution JSONB NOT NULL DEFAULT '{"easy": 30, "medium": 50, "hard": 20}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Derive duration_minutes from legacy time_limit_seconds if available and duration_minutes is default
UPDATE public.assessments
SET duration_minutes = ROUND(time_limit_seconds / 60.0)
WHERE time_limit_seconds IS NOT NULL 
  AND time_limit_seconds > 0 
  AND (duration_minutes IS NULL OR duration_minutes = 25);

-- Safely populate NULL skill_name values from skills table if skill_id reference exists
UPDATE public.assessments a
SET skill_name = s.name
FROM public.skills s
WHERE a.skill_id = s.id
  AND (a.skill_name IS NULL OR TRIM(a.skill_name) = '');

-- Audit & handle skill_name NOT NULL constraint safely
DO $$
DECLARE
  unmapped_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO unmapped_count 
  FROM public.assessments 
  WHERE skill_name IS NULL OR TRIM(skill_name) = '';

  IF unmapped_count = 0 THEN
    ALTER TABLE public.assessments ALTER COLUMN skill_name SET NOT NULL;
    RAISE NOTICE 'SUCCESS: All assessment rows mapped. assessments.skill_name set to NOT NULL.';
  ELSE
    RAISE NOTICE 'WARNING: % assessment row(s) could not be mapped from public.skills (skill_id was NULL or not found in skills table). Column skill_name kept NULLABLE to preserve legacy data.', unmapped_count;
  END IF;
END $$;

-- Idempotently add UNIQUE constraint on skill_name if no duplicate skill_names exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessments_skill_name_key'
  ) THEN
    IF NOT EXISTS (
      SELECT skill_name FROM public.assessments 
      WHERE skill_name IS NOT NULL 
      GROUP BY skill_name HAVING COUNT(*) > 1
    ) THEN
      ALTER TABLE public.assessments ADD CONSTRAINT assessments_skill_name_key UNIQUE (skill_name);
      RAISE NOTICE 'Added UNIQUE constraint assessments_skill_name_key.';
    ELSE
      RAISE NOTICE 'Duplicate skill_name values detected in assessments; skipping UNIQUE constraint addition to preserve legacy rows.';
    END IF;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- SECTION 3: REPAIR / CREATE PUBLIC.ASSESSMENT_ATTEMPTS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.assessment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  skill_id UUID NOT NULL,
  assessment_id UUID NOT NULL,
  seed TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  status TEXT NOT NULL DEFAULT 'in_progress',
  score INTEGER,
  competency_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  grading_manifest JSONB NOT NULL DEFAULT '{}'::jsonb,
  question_fingerprints TEXT[] NOT NULL DEFAULT '{}',
  submitted_answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluation JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '25 minutes'),
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure all required columns exist in case assessment_attempts pre-existed with partial columns
ALTER TABLE public.assessment_attempts
  ADD COLUMN IF NOT EXISTS seed TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'in_progress',
  ADD COLUMN IF NOT EXISTS score INTEGER,
  ADD COLUMN IF NOT EXISTS competency_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS generated_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS grading_manifest JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS question_fingerprints TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS submitted_answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS evaluation JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '25 minutes'),
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Enforce status CHECK constraint idempotently
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessment_attempts_status_check'
  ) THEN
    ALTER TABLE public.assessment_attempts 
      ADD CONSTRAINT assessment_attempts_status_check 
      CHECK (status IN ('in_progress', 'submitted', 'passed', 'failed', 'expired'));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- SECTION 4: FOREIGN KEYS (WITH SAFE ORPHAN CHECKS)
-- ----------------------------------------------------------------------------

-- assessment_attempts.user_id -> auth.users(id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessment_attempts_user_id_fkey'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.assessment_attempts a
      LEFT JOIN auth.users u ON a.user_id = u.id
      WHERE u.id IS NULL
    ) THEN
      ALTER TABLE public.assessment_attempts
        ADD CONSTRAINT assessment_attempts_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
      RAISE NOTICE 'Added FK assessment_attempts_user_id_fkey.';
    ELSE
      RAISE NOTICE 'WARNING: Orphan user_id values found in assessment_attempts; skipping FK creation for user_id to prevent migration failure.';
    END IF;
  END IF;
END $$;

-- assessment_attempts.skill_id -> public.skills(id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessment_attempts_skill_id_fkey'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.assessment_attempts a
      LEFT JOIN public.skills s ON a.skill_id = s.id
      WHERE s.id IS NULL
    ) THEN
      ALTER TABLE public.assessment_attempts
        ADD CONSTRAINT assessment_attempts_skill_id_fkey
        FOREIGN KEY (skill_id) REFERENCES public.skills(id) ON DELETE CASCADE;
      RAISE NOTICE 'Added FK assessment_attempts_skill_id_fkey.';
    ELSE
      RAISE NOTICE 'WARNING: Orphan skill_id values found in assessment_attempts; skipping FK creation for skill_id to prevent migration failure.';
    END IF;
  END IF;
END $$;

-- assessment_attempts.assessment_id -> public.assessments(id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessment_attempts_assessment_id_fkey'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.assessment_attempts a
      LEFT JOIN public.assessments ast ON a.assessment_id = ast.id
      WHERE ast.id IS NULL
    ) THEN
      ALTER TABLE public.assessment_attempts
        ADD CONSTRAINT assessment_attempts_assessment_id_fkey
        FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;
      RAISE NOTICE 'Added FK assessment_attempts_assessment_id_fkey.';
    ELSE
      RAISE NOTICE 'WARNING: Orphan assessment_id values found in assessment_attempts; skipping FK creation for assessment_id to prevent migration failure.';
    END IF;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- SECTION 5: INDEXES
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_assessments_skill_name ON public.assessments(skill_name);
CREATE INDEX IF NOT EXISTS idx_assessments_is_active ON public.assessments(is_active);

CREATE INDEX IF NOT EXISTS idx_assessment_attempts_user_id ON public.assessment_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_skill_id ON public.assessment_attempts(skill_id);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_assessment_id ON public.assessment_attempts(assessment_id);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_status ON public.assessment_attempts(status);

-- ----------------------------------------------------------------------------
-- SECTION 6: TRIGGERS
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS set_assessments_updated_at ON public.assessments;
CREATE TRIGGER set_assessments_updated_at
  BEFORE UPDATE ON public.assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_assessment_attempts_updated_at ON public.assessment_attempts;
CREATE TRIGGER set_assessment_attempts_updated_at
  BEFORE UPDATE ON public.assessment_attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- SECTION 7: ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- 1. Enable RLS on both tables
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;

-- 2. Clean up legacy/insecure policies on public.assessments
DROP POLICY IF EXISTS "Assessments are viewable by authenticated users" ON public.assessments;
DROP POLICY IF EXISTS "Active assessments are readable by authenticated users" ON public.assessments;
DROP POLICY IF EXISTS "Authenticated users can insert assessments" ON public.assessments;
DROP POLICY IF EXISTS "Authenticated users can update assessments" ON public.assessments;
DROP POLICY IF EXISTS "Service role manages assessments" ON public.assessments;

-- Secure Policy for public.assessments (Catalog Data):
-- READ-ONLY for authenticated users & visitors (active assessments only).
-- NO INSERT / UPDATE / DELETE policies exist for authenticated/anon roles.
-- Catalog administration is restricted exclusively to service_role / DB admins.
CREATE POLICY "Active assessments are readable by authenticated users"
  ON public.assessments
  FOR SELECT
  TO authenticated, anon
  USING (is_active = true);

-- 3. Clean up existing policies on public.assessment_attempts
DROP POLICY IF EXISTS "Users can view their own assessment attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can insert their own assessment attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can update their own assessment attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can delete their own assessment attempts" ON public.assessment_attempts;

-- Owner Isolation Policies for public.assessment_attempts:
CREATE POLICY "Users can view their own assessment attempts"
  ON public.assessment_attempts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own assessment attempts"
  ON public.assessment_attempts
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own assessment attempts"
  ON public.assessment_attempts
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own assessment attempts"
  ON public.assessment_attempts
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- SECTION 8: TABLE GRANTS
-- ----------------------------------------------------------------------------
GRANT SELECT ON public.assessments TO anon, authenticated;
GRANT ALL ON public.assessments TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessment_attempts TO authenticated;
GRANT ALL ON public.assessment_attempts TO service_role;

-- ----------------------------------------------------------------------------
-- SECTION 9: NOTIFY POSTGREST SCHEMA CACHE RELOAD
-- ----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
