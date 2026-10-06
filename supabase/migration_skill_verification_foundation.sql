-- =============================================================================
-- Migration: Skill Verification Engine Foundation
-- Phase 3: Evidence-to-Skill Linking, Simplified Statuses, and Multi-Table RLS
-- =============================================================================

-- 1. Safely add 'supported' and 'pending' to public.skill_verification_status ENUM
DO $$ BEGIN
  ALTER TYPE public.skill_verification_status ADD VALUE IF NOT EXISTS 'supported';
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TYPE public.skill_verification_status ADD VALUE IF NOT EXISTS 'pending';
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. Migrate any legacy 'in_review' status to 'pending'
DO $$ BEGIN
  UPDATE public.skills 
  SET status = 'pending' 
  WHERE status::text = 'in_review';
EXCEPTION
  WHEN undefined_table THEN null;
END $$;

-- 3. Create skill_evidence relationship table
CREATE TABLE IF NOT EXISTS public.skill_evidence (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  skill_id UUID REFERENCES public.skills(id) ON DELETE CASCADE NOT NULL,
  evidence_id UUID REFERENCES public.provider_evidence(id) ON DELETE CASCADE NOT NULL,
  link_type TEXT DEFAULT 'auto' NOT NULL CHECK (link_type IN ('auto', 'manual')),
  relevance_score INTEGER DEFAULT 100 NOT NULL CHECK (relevance_score >= 0 AND relevance_score <= 100),
  confidence TEXT DEFAULT 'high' NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT uq_skill_evidence UNIQUE (skill_id, evidence_id)
);

-- 4. Create performance indexes for relationship lookups
CREATE INDEX IF NOT EXISTS idx_skill_evidence_user ON public.skill_evidence(user_id);
CREATE INDEX IF NOT EXISTS idx_skill_evidence_skill ON public.skill_evidence(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_evidence_evidence ON public.skill_evidence(evidence_id);

-- 5. Trigger for updated_at on skill_evidence
DROP TRIGGER IF EXISTS trigger_skill_evidence_updated_at ON public.skill_evidence;
CREATE TRIGGER trigger_skill_evidence_updated_at
  BEFORE UPDATE ON public.skill_evidence
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 6. Enable Row Level Security
ALTER TABLE public.skill_evidence ENABLE ROW LEVEL SECURITY;

-- 7. Drop existing policies if any to ensure clean idempotent creation
DROP POLICY IF EXISTS "Users can view own skill evidence" ON public.skill_evidence;
DROP POLICY IF EXISTS "Users can insert own skill evidence" ON public.skill_evidence;
DROP POLICY IF EXISTS "Users can update own skill evidence" ON public.skill_evidence;
DROP POLICY IF EXISTS "Users can delete own skill evidence" ON public.skill_evidence;

-- 8. RLS Policies with Multi-Table Cross-User Validation
-- SELECT: Users can only view their own evidence links
CREATE POLICY "Users can view own skill evidence" 
  ON public.skill_evidence FOR SELECT 
  USING (auth.uid() = user_id);

-- INSERT: Validates user_id AND ensures skill_id and evidence_id belong to the same authenticated user
CREATE POLICY "Users can insert own skill evidence" 
  ON public.skill_evidence FOR INSERT 
  WITH CHECK (
    auth.uid() = user_id 
    AND EXISTS (
      SELECT 1 FROM public.skills s 
      WHERE s.id = skill_id AND s.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.provider_evidence e 
      WHERE e.id = evidence_id AND e.user_id = auth.uid()
    )
  );

-- UPDATE: Validates user_id AND ensures skill_id and evidence_id belong to the same authenticated user
CREATE POLICY "Users can update own skill evidence" 
  ON public.skill_evidence FOR UPDATE 
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id 
    AND EXISTS (
      SELECT 1 FROM public.skills s 
      WHERE s.id = skill_id AND s.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.provider_evidence e 
      WHERE e.id = evidence_id AND e.user_id = auth.uid()
    )
  );

-- DELETE: Users can only delete their own evidence links
CREATE POLICY "Users can delete own skill evidence" 
  ON public.skill_evidence FOR DELETE 
  USING (auth.uid() = user_id);

-- 9. Grants
GRANT ALL ON TABLE public.skill_evidence TO authenticated;
GRANT ALL ON TABLE public.skill_evidence TO service_role;
