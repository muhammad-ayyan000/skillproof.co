-- SQL Schema for SkillProof Profiles Table
-- Run this in your Supabase SQL Editor to initialize the database schema

-- Create profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT,
  username TEXT UNIQUE,
  headline TEXT,
  bio TEXT,
  location TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist to avoid duplicate errors
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can create own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

-- Create policies for RLS
CREATE POLICY "Users can view own profile" 
  ON public.profiles FOR SELECT 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own profile" 
  ON public.profiles FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" 
  ON public.profiles FOR UPDATE 
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Trigger to automatically update updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_profiles_updated_at ON public.profiles;
CREATE TRIGGER trigger_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Trigger to automatically create a profile when a new user signs up in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  base_username TEXT;
  clean_username TEXT;
  counter INT := 1;
BEGIN
  -- Derive initial username from email
  base_username := split_part(NEW.email, '@', 1);
  -- Clean non-alphanumeric chars
  clean_username := regexp_replace(base_username, '[^a-zA-Z0-9_]', '', 'g');
  
  -- Handle empty or very short usernames
  IF clean_username = '' OR length(clean_username) < 3 THEN
    clean_username := 'user_' || substring(NEW.id::text, 1, 8);
  END IF;

  -- Ensure uniqueness of username
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = clean_username) LOOP
    clean_username := base_username || counter::text;
    counter := counter + 1;
  END LOOP;

  INSERT INTO public.profiles (user_id, email, full_name, username)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    clean_username
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger on auth.users insert
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Skills system schema

-- 1. Create skill_verification_status ENUM
DO $$ BEGIN
    CREATE TYPE public.skill_verification_status AS ENUM ('unverified', 'supported', 'pending', 'verified');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TYPE public.skill_verification_status ADD VALUE IF NOT EXISTS 'supported';
    ALTER TYPE public.skill_verification_status ADD VALUE IF NOT EXISTS 'pending';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Create skill_catalog table
CREATE TABLE IF NOT EXISTS public.skill_catalog (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  category TEXT NOT NULL,
  icon_name TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on skill_catalog
ALTER TABLE public.skill_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view active skills" ON public.skill_catalog;
CREATE POLICY "Anyone can view active skills" 
  ON public.skill_catalog FOR SELECT 
  USING (is_active = true);

-- 3. Create user skills table (if not exists)
CREATE TABLE IF NOT EXISTS public.skills (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  level TEXT NOT NULL,
  status public.skill_verification_status DEFAULT 'unverified' NOT NULL,
  score INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on skills
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;

-- Drop policies to avoid duplicate errors
DROP POLICY IF EXISTS "Users can view own skills" ON public.skills;
DROP POLICY IF EXISTS "Users can insert own skills" ON public.skills;
DROP POLICY IF EXISTS "Users can update own skills" ON public.skills;
DROP POLICY IF EXISTS "Users can delete own skills" ON public.skills;

CREATE POLICY "Users can view own skills" 
  ON public.skills FOR SELECT 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own skills" 
  ON public.skills FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own skills" 
  ON public.skills FOR UPDATE 
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own skills" 
  ON public.skills FOR DELETE 
  USING (auth.uid() = user_id);

-- Trigger for updated_at on skills
DROP TRIGGER IF EXISTS trigger_skills_updated_at ON public.skills;
CREATE TRIGGER trigger_skills_updated_at
  BEFORE UPDATE ON public.skills
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 4. Seed data for skill_catalog
INSERT INTO public.skill_catalog (name, slug, description, category, icon_name) VALUES
('AntiGravity', 'antigravity', 'Advanced Agentic AI Assistant', 'AI Tools & Productivity', 'bot'),
('GitHub Desktop', 'github-desktop', 'GUI for managing Git repositories', 'Git & GitHub', 'github'),
('Vercel', 'vercel', 'Deployment and hosting for frontend applications', 'Cloud & Infrastructure', 'cloud'),
('Windsurf', 'windsurf', 'AI-powered IDE and coding assistant', 'AI-Assisted Coding', 'code'),
('Social Coach', 'social-coach', 'AI assistant for social media', 'AI Tools & Productivity', 'message-square'),
('Graphic Design', 'graphic-design', 'Visual content creation using tools like GIMP, Inkscape, Adobe', 'Design/Creative', 'pen-tool'),
('Video Editing', 'video-editing', 'Editing and producing video content', 'Design/Creative', 'video'),
('Reddit Posting', 'reddit-posting', 'Community engagement and marketing on Reddit', 'Social Media Management', 'message-circle'),
('Recruiting', 'recruiting', 'Talent acquisition and sourcing', 'Professional', 'users'),
('Google Sheets', 'google-sheets', 'Spreadsheet creation and data analysis', 'Productivity', 'table'),
('Google Docs', 'google-docs', 'Document creation and collaboration', 'Productivity', 'file-text'),
('Google Slides', 'google-slides', 'Presentation creation and design', 'Productivity', 'presentation'),
('Google Sheets Scripting with AI Tools', 'google-sheets-ai-scripting', 'Automating Sheets with Apps Script and AI', 'Automation', 'code'),
('Prompt Engineering', 'prompt-engineering', 'Designing effective prompts for AI models', 'AI Tools & Productivity', 'terminal'),
('Frontend Development', 'frontend-development', 'Building user interfaces for the web', 'Web Development', 'layout'),
('Backend Development', 'backend-development', 'Building server-side logic and APIs', 'Web Development', 'server'),
('Full-Stack Development', 'full-stack-development', 'End-to-end web application development', 'Web Development', 'layers'),
('React', 'react', 'JavaScript library for building user interfaces', 'Frontend Development', 'code'),
('Next.js', 'nextjs', 'React framework for production', 'Frontend Development', 'triangle'),
('TypeScript', 'typescript', 'Typed superset of JavaScript', 'Programming Languages', 'file-code'),
('Python', 'python', 'General-purpose programming language', 'Programming Languages', 'terminal'),
('UI/UX Design', 'ui-ux-design', 'User interface and experience design', 'Design/Creative', 'layout-template'),
('Figma', 'figma', 'Collaborative interface design tool', 'Design/Creative', 'figma'),
('Digital Marketing', 'digital-marketing', 'Online marketing and advertising', 'Professional', 'trending-up'),
('SEO', 'seo', 'Search Engine Optimization', 'Professional', 'search'),
('Data Analysis', 'data-analysis', 'Extracting insights from data', 'Professional', 'bar-chart')
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  icon_name = EXCLUDED.icon_name;

-- 5. Grant permissions to authenticated, anon, and service_role
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Profiles permissions
GRANT ALL ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;
GRANT SELECT ON TABLE public.profiles TO anon;

-- Skill catalog permissions
GRANT SELECT ON TABLE public.skill_catalog TO anon, authenticated;
GRANT ALL ON TABLE public.skill_catalog TO service_role;

-- Skills permissions (Row Level Security ensures users only access their own rows)
GRANT ALL ON TABLE public.skills TO authenticated;
GRANT ALL ON TABLE public.skills TO service_role;
GRANT SELECT ON TABLE public.skills TO anon;

-- =============================================================================
-- 6. Connected Accounts, Provider Evidence, and Sync Records Migration
-- =============================================================================

-- Connected Accounts Table (Provider-Agnostic)
CREATE TABLE IF NOT EXISTS public.connected_accounts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  provider TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Safely add missing columns to connected_accounts
ALTER TABLE public.connected_accounts 
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  ADD COLUMN IF NOT EXISTS provider_account_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_username TEXT,
  ADD COLUMN IF NOT EXISTS profile_url TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS access_token TEXT,
  ADD COLUMN IF NOT EXISTS refresh_token TEXT,
  ADD COLUMN IF NOT EXISTS token_expires_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS refresh_token_expires_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS scopes TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS connection_status TEXT DEFAULT 'connected' NOT NULL,
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS last_sync_error TEXT,
  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- Idempotent Constraints for connected_accounts
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_user_provider'
  ) THEN
    ALTER TABLE public.connected_accounts 
      ADD CONSTRAINT uq_user_provider UNIQUE (user_id, provider);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_provider_account'
  ) THEN
    ALTER TABLE public.connected_accounts 
      ADD CONSTRAINT uq_provider_account UNIQUE (provider, provider_account_id);
  END IF;

  -- Update provider CHECK constraint to allow 'dribbble'
  ALTER TABLE public.connected_accounts 
    DROP CONSTRAINT IF EXISTS connected_accounts_provider_check;

  ALTER TABLE public.connected_accounts 
    ADD CONSTRAINT connected_accounts_provider_check 
    CHECK (provider IN ('github', 'linkedin', 'behance', 'dribbble', 'reddit', 'vercel'));
END $$;

-- Trigger for updated_at on connected_accounts
DROP TRIGGER IF EXISTS trigger_connected_accounts_updated_at ON public.connected_accounts;
CREATE TRIGGER trigger_connected_accounts_updated_at
  BEFORE UPDATE ON public.connected_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Provider Evidence Table (Normalized & Minimal)
CREATE TABLE IF NOT EXISTS public.provider_evidence (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  connected_account_id UUID REFERENCES public.connected_accounts(id) ON DELETE CASCADE NOT NULL,
  provider TEXT NOT NULL, -- 'github'
  evidence_type TEXT NOT NULL, -- 'repository'
  external_id TEXT NOT NULL, -- GitHub repo ID
  title TEXT NOT NULL, -- Repository name
  url TEXT NOT NULL, -- html_url
  description TEXT,
  primary_language TEXT,
  languages JSONB DEFAULT '{}'::jsonb, -- e.g. {"TypeScript": 10240, "CSS": 2048}
  stars_count INTEGER DEFAULT 0 NOT NULL,
  forks_count INTEGER DEFAULT 0 NOT NULL,
  topics TEXT[] DEFAULT '{}',
  is_fork BOOLEAN DEFAULT false NOT NULL,
  is_archived BOOLEAN DEFAULT false NOT NULL,
  visibility TEXT DEFAULT 'public' NOT NULL,
  pushed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Idempotent Constraint for provider_evidence
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_evidence_item'
  ) THEN
    ALTER TABLE public.provider_evidence 
      ADD CONSTRAINT uq_evidence_item UNIQUE (connected_account_id, evidence_type, external_id);
  END IF;

  -- Update provider CHECK constraint to allow 'dribbble'
  ALTER TABLE public.provider_evidence 
    DROP CONSTRAINT IF EXISTS provider_evidence_provider_check;

  ALTER TABLE public.provider_evidence 
    ADD CONSTRAINT provider_evidence_provider_check 
    CHECK (provider IN ('github', 'linkedin', 'behance', 'dribbble', 'reddit', 'vercel'));
END $$;

-- Trigger for updated_at on provider_evidence
DROP TRIGGER IF EXISTS trigger_provider_evidence_updated_at ON public.provider_evidence;
CREATE TRIGGER trigger_provider_evidence_updated_at
  BEFORE UPDATE ON public.provider_evidence
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Sync Records Table (Audit Trail & Lifecycle)
CREATE TABLE IF NOT EXISTS public.sync_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  connected_account_id UUID REFERENCES public.connected_accounts(id) ON DELETE CASCADE NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL, -- 'started', 'completed', 'failed'
  items_synced INTEGER DEFAULT 0 NOT NULL,
  error_message TEXT,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Enable Row Level Security
ALTER TABLE public.connected_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_records ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any to prevent duplicate errors
DROP POLICY IF EXISTS "Users can view own connected accounts" ON public.connected_accounts;
DROP POLICY IF EXISTS "Users can insert own connected accounts" ON public.connected_accounts;
DROP POLICY IF EXISTS "Users can update own connected accounts" ON public.connected_accounts;
DROP POLICY IF EXISTS "Users can delete own connected accounts" ON public.connected_accounts;

DROP POLICY IF EXISTS "Users can view own provider evidence" ON public.provider_evidence;
DROP POLICY IF EXISTS "Users can insert own provider evidence" ON public.provider_evidence;
DROP POLICY IF EXISTS "Users can update own provider evidence" ON public.provider_evidence;
DROP POLICY IF EXISTS "Users can delete own provider evidence" ON public.provider_evidence;

DROP POLICY IF EXISTS "Users can view own sync records" ON public.sync_records;
DROP POLICY IF EXISTS "Users can insert own sync records" ON public.sync_records;
DROP POLICY IF EXISTS "Users can update own sync records" ON public.sync_records;
DROP POLICY IF EXISTS "Users can delete own sync records" ON public.sync_records;

-- RLS Policies for connected_accounts
CREATE POLICY "Users can view own connected accounts" ON public.connected_accounts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own connected accounts" ON public.connected_accounts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own connected accounts" ON public.connected_accounts FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own connected accounts" ON public.connected_accounts FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for provider_evidence
CREATE POLICY "Users can view own provider evidence" ON public.provider_evidence FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own provider evidence" ON public.provider_evidence FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own provider evidence" ON public.provider_evidence FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own provider evidence" ON public.provider_evidence FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for sync_records
CREATE POLICY "Users can view own sync records" ON public.sync_records FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own sync records" ON public.sync_records FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own sync records" ON public.sync_records FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own sync records" ON public.sync_records FOR DELETE USING (auth.uid() = user_id);

-- Grants
GRANT ALL ON TABLE public.connected_accounts TO authenticated;
GRANT ALL ON TABLE public.connected_accounts TO service_role;

GRANT ALL ON TABLE public.provider_evidence TO authenticated;
GRANT ALL ON TABLE public.provider_evidence TO service_role;

GRANT ALL ON TABLE public.sync_records TO authenticated;
GRANT ALL ON TABLE public.sync_records TO service_role;

-- =============================================================================
-- 7. Skill Evidence Relationship Table & Cross-User RLS
-- =============================================================================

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

CREATE INDEX IF NOT EXISTS idx_skill_evidence_user ON public.skill_evidence(user_id);
CREATE INDEX IF NOT EXISTS idx_skill_evidence_skill ON public.skill_evidence(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_evidence_evidence ON public.skill_evidence(evidence_id);

DROP TRIGGER IF EXISTS trigger_skill_evidence_updated_at ON public.skill_evidence;
CREATE TRIGGER trigger_skill_evidence_updated_at
  BEFORE UPDATE ON public.skill_evidence
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.skill_evidence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own skill evidence" ON public.skill_evidence;
DROP POLICY IF EXISTS "Users can insert own skill evidence" ON public.skill_evidence;
DROP POLICY IF EXISTS "Users can update own skill evidence" ON public.skill_evidence;
DROP POLICY IF EXISTS "Users can delete own skill evidence" ON public.skill_evidence;

CREATE POLICY "Users can view own skill evidence" 
  ON public.skill_evidence FOR SELECT 
  USING (auth.uid() = user_id);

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

CREATE POLICY "Users can delete own skill evidence" 
  ON public.skill_evidence FOR DELETE 
  USING (auth.uid() = user_id);

GRANT ALL ON TABLE public.skill_evidence TO authenticated;
GRANT ALL ON TABLE public.skill_evidence TO service_role;



