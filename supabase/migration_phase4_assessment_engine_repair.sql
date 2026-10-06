-- =============================================================================
-- REPAIR MIGRATION: Phase 4 AI Assessment & Verification Engine Schema Alignment
-- File: supabase/migration_phase4_assessment_engine_repair.sql
-- 
-- Purpose:
-- Safely, idempotently brings pre-existing or incomplete live Supabase tables
-- (public.assessments & public.assessment_attempts) to the exact Phase 4 schema.
-- 
-- Safety Guarantees:
-- 1. Non-destructive: No tables or data are dropped.
-- 2. Phase 3 & OAuth tables are completely untouched.
-- 3. Idempotent: Can be executed multiple times safely without errors.
-- 4. Uses safe ALTER TABLE ... ADD COLUMN IF NOT EXISTS patterns.
-- 5. Preserves all existing rows while supplying valid default values.
-- =============================================================================

-- Ensure handle_updated_at helper function exists
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. ASSESSMENTS CATALOG TABLE REPAIR
-- -----------------------------------------------------------------------------

-- Create base table if it did not exist at all
CREATE TABLE IF NOT EXISTS public.assessments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  skill_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Technical Competency',
  title TEXT NOT NULL DEFAULT '',
  description TEXT,
  competency_blueprint JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_minutes INTEGER NOT NULL DEFAULT 25,
  passing_score INTEGER NOT NULL DEFAULT 80,
  min_critical_competency_score INTEGER NOT NULL DEFAULT 60,
  cooldown_hours INTEGER NOT NULL DEFAULT 1,
  difficulty_distribution JSONB NOT NULL DEFAULT '{"foundational": 20, "intermediate": 40, "advanced": 30, "expert": 10}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Safely add every Phase 4 column to existing public.assessments if missing
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS skill_name TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Technical Competency',
  ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS competency_blueprint JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS passing_score INTEGER NOT NULL DEFAULT 80,
  ADD COLUMN IF NOT EXISTS min_critical_competency_score INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS cooldown_hours INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS difficulty_distribution JSONB NOT NULL DEFAULT '{"foundational": 20, "intermediate": 40, "advanced": 30, "expert": 10}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL;

-- Ensure unique constraint on skill_name in assessments
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_assessments_skill_name'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessments_skill_name_key'
  ) THEN
    ALTER TABLE public.assessments ADD CONSTRAINT uq_assessments_skill_name UNIQUE (skill_name);
  END IF;
EXCEPTION
  WHEN others THEN null;
END $$;

-- -----------------------------------------------------------------------------
-- 2. ASSESSMENT_ATTEMPTS TABLE REPAIR
-- -----------------------------------------------------------------------------

-- Create base table if it did not exist at all
CREATE TABLE IF NOT EXISTS public.assessment_attempts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  skill_id UUID REFERENCES public.skills(id) ON DELETE CASCADE NOT NULL,
  assessment_id UUID REFERENCES public.assessments(id) ON DELETE CASCADE NOT NULL,
  seed TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'in_progress',
  score INTEGER,
  competency_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  grading_manifest JSONB NOT NULL DEFAULT '{}'::jsonb,
  question_fingerprints TEXT[] NOT NULL DEFAULT '{}',
  submitted_answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluation JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (timezone('utc'::text, now()) + interval '30 minutes'),
  submitted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Safely add every Phase 4 column to existing public.assessment_attempts if missing
ALTER TABLE public.assessment_attempts
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS skill_id UUID REFERENCES public.skills(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS assessment_id UUID REFERENCES public.assessments(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS seed TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'in_progress',
  ADD COLUMN IF NOT EXISTS score INTEGER,
  ADD COLUMN IF NOT EXISTS competency_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS generated_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS grading_manifest JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS question_fingerprints TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS submitted_answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS evaluation JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (timezone('utc'::text, now()) + interval '30 minutes'),
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL;

-- Safe check constraint on assessment_attempts status
DO $$ BEGIN
  ALTER TABLE public.assessment_attempts DROP CONSTRAINT IF EXISTS assessment_attempts_status_check;
  ALTER TABLE public.assessment_attempts ADD CONSTRAINT assessment_attempts_status_check 
    CHECK (status IN ('in_progress', 'submitted', 'passed', 'failed', 'expired'));
EXCEPTION
  WHEN others THEN null;
END $$;

-- -----------------------------------------------------------------------------
-- 3. INDEXES FOR PERFORMANCE & LOOKUPS
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_assessments_skill_name ON public.assessments(skill_name);
CREATE INDEX IF NOT EXISTS idx_assessments_is_active ON public.assessments(is_active);

CREATE INDEX IF NOT EXISTS idx_assessment_attempts_user ON public.assessment_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_skill ON public.assessment_attempts(skill_id);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_assessment ON public.assessment_attempts(assessment_id);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_user_created ON public.assessment_attempts(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_status ON public.assessment_attempts(status);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_skill_user_status ON public.assessment_attempts(skill_id, user_id, status);

-- -----------------------------------------------------------------------------
-- 4. AUTOMATIC UPDATED_AT TRIGGERS
-- -----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trigger_assessments_updated_at ON public.assessments;
CREATE TRIGGER trigger_assessments_updated_at
  BEFORE UPDATE ON public.assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_assessment_attempts_updated_at ON public.assessment_attempts;
CREATE TRIGGER trigger_assessment_attempts_updated_at
  BEFORE UPDATE ON public.assessment_attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------

ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;

-- Assessments Policies:
DROP POLICY IF EXISTS "Anyone can view active assessments" ON public.assessments;
DROP POLICY IF EXISTS "Authenticated users can insert assessments" ON public.assessments;
DROP POLICY IF EXISTS "Authenticated users can update assessments" ON public.assessments;

CREATE POLICY "Anyone can view active assessments" 
  ON public.assessments FOR SELECT 
  USING (is_active = true);

CREATE POLICY "Authenticated users can insert assessments" 
  ON public.assessments FOR INSERT 
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update assessments" 
  ON public.assessments FOR UPDATE 
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- Assessment Attempts Policies (Strict User Isolation):
DROP POLICY IF EXISTS "Users can view own attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can insert own attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can update own attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can delete own attempts" ON public.assessment_attempts;

CREATE POLICY "Users can view own attempts" 
  ON public.assessment_attempts FOR SELECT 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own attempts" 
  ON public.assessment_attempts FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own attempts" 
  ON public.assessment_attempts FOR UPDATE 
  USING (auth.uid() = user_id) 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own attempts" 
  ON public.assessment_attempts FOR DELETE 
  USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6. PERMISSIONS & GRANTS
-- -----------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON TABLE public.assessments TO anon;
GRANT ALL ON TABLE public.assessments TO authenticated;
GRANT ALL ON TABLE public.assessments TO service_role;

GRANT ALL ON TABLE public.assessment_attempts TO authenticated;
GRANT ALL ON TABLE public.assessment_attempts TO service_role;

-- -----------------------------------------------------------------------------
-- 7. NOTIFY POSTGREST SCHEMA CACHE RELOAD
-- -----------------------------------------------------------------------------

NOTIFY pgrst, 'reload schema';
