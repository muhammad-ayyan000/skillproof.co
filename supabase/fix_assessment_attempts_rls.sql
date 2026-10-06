-- Fix Supabase Permission Denied Error & RLS Configuration for public.assessment_attempts
-- Ensures authenticated users can update their own assessment attempts while strictly maintaining owner isolation.

-- 1. Ensure Schema Usage Grants
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- 2. Table Level Grants
-- Grant explicit table privileges to authenticated users and full privileges to service_role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.assessment_attempts TO authenticated;
GRANT ALL ON TABLE public.assessment_attempts TO service_role;

-- 3. Ensure Row Level Security is Enabled
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;

-- 4. Clean Up Existing Policies on public.assessment_attempts
DROP POLICY IF EXISTS "Users can view their own assessment attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can insert their own assessment attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can update their own assessment attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "Users can delete their own assessment attempts" ON public.assessment_attempts;

-- 5. Define Owner Isolation RLS Policies

-- SELECT Policy: Required for reading attempt data and for row visibility during UPDATE
CREATE POLICY "Users can view their own assessment attempts"
  ON public.assessment_attempts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- INSERT Policy: Allows users to start an assessment attempt under their own user_id
CREATE POLICY "Users can insert their own assessment attempts"
  ON public.assessment_attempts
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- UPDATE Policy: Verifies both USING (existing row owner) and WITH CHECK (updated row owner)
CREATE POLICY "Users can update their own assessment attempts"
  ON public.assessment_attempts
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- DELETE Policy: Allows users to delete their own assessment attempt record if required
CREATE POLICY "Users can delete their own assessment attempts"
  ON public.assessment_attempts
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
