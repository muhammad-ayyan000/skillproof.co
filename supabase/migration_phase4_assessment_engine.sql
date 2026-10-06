-- =============================================================================
-- MIGRATION: Phase 4 AI-Powered Adaptive Assessment & Verification Engine
-- Safe, non-destructive migration for live Supabase database
-- =============================================================================

-- 1. Create assessments catalog table
CREATE TABLE IF NOT EXISTS public.assessments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  skill_name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  competency_blueprint JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_minutes INTEGER NOT NULL DEFAULT 25,
  passing_score INTEGER NOT NULL DEFAULT 80,
  min_critical_competency_score INTEGER NOT NULL DEFAULT 60,
  cooldown_hours INTEGER NOT NULL DEFAULT 1,
  difficulty_distribution JSONB DEFAULT '{"foundational": 20, "intermediate": 40, "advanced": 30, "expert": 10}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Create assessment_attempts table
CREATE TABLE IF NOT EXISTS public.assessment_attempts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  skill_id UUID REFERENCES public.skills(id) ON DELETE CASCADE NOT NULL,
  assessment_id UUID REFERENCES public.assessments(id) ON DELETE CASCADE NOT NULL,
  seed TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'passed', 'failed', 'expired')),
  score INTEGER,
  competency_scores JSONB DEFAULT '{}'::jsonb,
  generated_questions JSONB NOT NULL DEFAULT '[]'::jsonb, -- Client-safe questions without answer keys
  grading_manifest JSONB NOT NULL DEFAULT '{}'::jsonb,   -- Server-only answer keys, rubrics & explanations
  question_fingerprints TEXT[] DEFAULT '{}',             -- Hashes to prevent repeat questions across attempts
  submitted_answers JSONB DEFAULT '{}'::jsonb,
  evaluation JSONB DEFAULT '{}'::jsonb,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  submitted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Create performance indexes
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_user ON public.assessment_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_skill ON public.assessment_attempts(skill_id);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_user_created ON public.assessment_attempts(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_status ON public.assessment_attempts(status);
CREATE INDEX IF NOT EXISTS idx_assessments_skill_name ON public.assessments(skill_name);

-- 4. Trigger for updated_at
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

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies for assessments
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'assessments' AND policyname = 'Anyone can view active assessments') THEN
    CREATE POLICY "Anyone can view active assessments" ON public.assessments FOR SELECT USING (is_active = true);
  END IF;
END $$;

-- 7. RLS Policies for assessment_attempts
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'assessment_attempts' AND policyname = 'Users can view own attempts') THEN
    CREATE POLICY "Users can view own attempts" ON public.assessment_attempts FOR SELECT USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'assessment_attempts' AND policyname = 'Users can insert own attempts') THEN
    CREATE POLICY "Users can insert own attempts" ON public.assessment_attempts FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'assessment_attempts' AND policyname = 'Users can update own attempts') THEN
    CREATE POLICY "Users can update own attempts" ON public.assessment_attempts FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'assessment_attempts' AND policyname = 'Users can delete own attempts') THEN
    CREATE POLICY "Users can delete own attempts" ON public.assessment_attempts FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

-- 8. Grants
GRANT SELECT ON TABLE public.assessments TO authenticated, anon;
GRANT ALL ON TABLE public.assessments TO service_role;

GRANT ALL ON TABLE public.assessment_attempts TO authenticated;
GRANT ALL ON TABLE public.assessment_attempts TO service_role;
