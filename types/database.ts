/**
 * Supabase Database Type Definitions Placeholder
 *
 * Designed to mirror PostgreSQL schema for SkillProof data models:
 * - profiles
 * - skills
 * - evidence_items
 * - assessments
 * - certificates
 * - connected_accounts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_id: string;
          email: string;
          full_name: string | null;
          username: string | null;
          headline: string | null;
          bio: string | null;
          location: string | null;
          avatar_url: string | null;
          is_public: boolean;
          givegigs_opt_in: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          email: string;
          full_name?: string | null;
          username?: string | null;
          headline?: string | null;
          bio?: string | null;
          location?: string | null;
          avatar_url?: string | null;
          is_public?: boolean;
          givegigs_opt_in?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          email?: string;
          full_name?: string | null;
          username?: string | null;
          headline?: string | null;
          bio?: string | null;
          location?: string | null;
          avatar_url?: string | null;
          is_public?: boolean;
          givegigs_opt_in?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      skill_catalog: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          category: string;
          icon_name: string | null;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string | null;
          category: string;
          icon_name?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          category?: string;
          icon_name?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
      };
      skills: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          category: string;
          level: string;
          status: "unverified" | "supported" | "pending" | "verified";
          score: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          category: string;
          level?: string;
          status?: "unverified" | "supported" | "pending" | "verified";
          score?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          category?: string;
          level?: string;
          status?: "unverified" | "supported" | "pending" | "verified";
          score?: number | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      connected_accounts: {
        Row: {
          id: string;
          user_id: string;
          provider: string;
          provider_account_id: string;
          provider_username: string;
          profile_url: string | null;
          avatar_url: string | null;
          access_token: string;
          refresh_token: string | null;
          token_expires_at: string | null;
          refresh_token_expires_at: string | null;
          scopes: string[];
          is_active: boolean;
          connection_status: string;
          last_synced_at: string | null;
          last_sync_error: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
          connected_at?: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          provider: string;
          provider_account_id: string;
          provider_username: string;
          profile_url?: string | null;
          avatar_url?: string | null;
          access_token: string;
          refresh_token?: string | null;
          token_expires_at?: string | null;
          refresh_token_expires_at?: string | null;
          scopes?: string[];
          is_active?: boolean;
          connection_status?: string;
          last_synced_at?: string | null;
          last_sync_error?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
          connected_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          provider?: string;
          provider_account_id?: string;
          provider_username?: string;
          profile_url?: string | null;
          avatar_url?: string | null;
          access_token?: string;
          refresh_token?: string | null;
          token_expires_at?: string | null;
          refresh_token_expires_at?: string | null;
          scopes?: string[];
          is_active?: boolean;
          connection_status?: string;
          last_synced_at?: string | null;
          last_sync_error?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
          connected_at?: string | null;
        };
      };
      provider_evidence: {
        Row: {
          id: string;
          user_id: string;
          connected_account_id: string;
          provider: string;
          evidence_type: string;
          external_id: string;
          title: string;
          url: string;
          description: string | null;
          primary_language: string | null;
          languages: Json;
          stars_count: number;
          forks_count: number;
          topics: string[];
          is_fork: boolean;
          is_archived: boolean;
          visibility: string;
          pushed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          connected_account_id: string;
          provider: string;
          evidence_type?: string;
          external_id: string;
          title: string;
          url: string;
          description?: string | null;
          primary_language?: string | null;
          languages?: Json;
          stars_count?: number;
          forks_count?: number;
          topics?: string[];
          is_fork?: boolean;
          is_archived?: boolean;
          visibility?: string;
          pushed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          connected_account_id?: string;
          provider?: string;
          evidence_type?: string;
          external_id?: string;
          title?: string;
          url?: string;
          description?: string | null;
          primary_language?: string | null;
          languages?: Json;
          stars_count?: number;
          forks_count?: number;
          topics?: string[];
          is_fork?: boolean;
          is_archived?: boolean;
          visibility?: string;
          pushed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      sync_records: {
        Row: {
          id: string;
          user_id: string;
          connected_account_id: string;
          provider: string;
          status: string;
          items_synced: number;
          error_message: string | null;
          started_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          connected_account_id: string;
          provider: string;
          status?: string;
          items_synced?: number;
          error_message?: string | null;
          started_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          connected_account_id?: string;
          provider?: string;
          status?: string;
          items_synced?: number;
          error_message?: string | null;
          started_at?: string;
          completed_at?: string | null;
        };
      };
      skill_evidence: {
        Row: {
          id: string;
          user_id: string;
          skill_id: string;
          evidence_id: string;
          link_type: "auto" | "manual";
          relevance_score: number;
          confidence: "high" | "medium" | "low";
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          skill_id: string;
          evidence_id: string;
          link_type?: "auto" | "manual";
          relevance_score?: number;
          confidence?: "high" | "medium" | "low";
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          skill_id?: string;
          evidence_id?: string;
          link_type?: "auto" | "manual";
          relevance_score?: number;
          confidence?: "high" | "medium" | "low";
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
      };
      assessments: {
        Row: {
          id: string;
          skill_id?: string;
          skill_name: string;
          category: string;
          assessment_type: string;
          title: string;
          description: string | null;
          competency_blueprint: Json;
          duration_minutes: number;
          passing_score: number;
          min_critical_competency_score: number;
          cooldown_hours: number;
          difficulty_distribution: Json;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          skill_id?: string;
          skill_name: string;
          category: string;
          assessment_type?: string;
          title: string;
          description?: string | null;
          competency_blueprint?: Json;
          duration_minutes?: number;
          passing_score?: number;
          min_critical_competency_score?: number;
          cooldown_hours?: number;
          difficulty_distribution?: Json;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          skill_id?: string;
          skill_name?: string;
          category?: string;
          assessment_type?: string;
          title?: string;
          description?: string | null;
          competency_blueprint?: Json;
          duration_minutes?: number;
          passing_score?: number;
          min_critical_competency_score?: number;
          cooldown_hours?: number;
          difficulty_distribution?: Json;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      assessment_attempts: {
        Row: {
          id: string;
          user_id: string;
          skill_id: string;
          assessment_id: string;
          seed: string;
          status: "in_progress" | "submitted" | "passed" | "failed" | "expired";
          score: number | null;
          competency_scores: Json;
          generated_questions: Json;
          grading_manifest: Json;
          question_fingerprints: string[];
          submitted_answers: Json;
          evaluation: Json;
          started_at: string;
          expires_at: string;
          submitted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          skill_id: string;
          assessment_id: string;
          seed: string;
          status?: "in_progress" | "submitted" | "passed" | "failed" | "expired";
          score?: number | null;
          competency_scores?: Json;
          generated_questions?: Json;
          grading_manifest?: Json;
          question_fingerprints?: string[];
          submitted_answers?: Json;
          evaluation?: Json;
          started_at?: string;
          expires_at: string;
          submitted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          skill_id?: string;
          assessment_id?: string;
          seed?: string;
          status?: "in_progress" | "submitted" | "passed" | "failed" | "expired";
          score?: number | null;
          competency_scores?: Json;
          generated_questions?: Json;
          grading_manifest?: Json;
          question_fingerprints?: string[];
          submitted_answers?: Json;
          evaluation?: Json;
          started_at?: string;
          expires_at?: string;
          submitted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      certificates: {
        Row: {
          id: string;
          certificate_number: string;
          user_id: string;
          skill_id: string;
          attempt_id: string;
          skill_name: string;
          category: string;
          final_score: number;
          mcq_score: number;
          project_score: number;
          project_title: string | null;
          project_description: string | null;
          project_url: string | null;
          evidence_type: string | null;
          issue_date: string;
          is_valid: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          certificate_number?: string;
          user_id: string;
          skill_id: string;
          attempt_id: string;
          skill_name: string;
          category: string;
          final_score: number;
          mcq_score: number;
          project_score: number;
          project_title?: string | null;
          project_description?: string | null;
          project_url?: string | null;
          evidence_type?: string | null;
          issue_date?: string;
          is_valid?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          certificate_number?: string;
          user_id?: string;
          skill_id?: string;
          attempt_id?: string;
          skill_name?: string;
          category?: string;
          final_score?: number;
          mcq_score?: number;
          project_score?: number;
          project_title?: string | null;
          project_description?: string | null;
          project_url?: string | null;
          evidence_type?: string | null;
          issue_date?: string;
          is_valid?: boolean;
          created_at?: string;
        };
      };
      identity_verifications: {
        Row: {
          id: string;
          user_id: string;
          provider: string;
          provider_verification_id: string | null;
          status: "unverified" | "pending" | "verified" | "rejected" | "needs_review";
          verified_name: string | null;
          country_code: string | null;
          submitted_at: string | null;
          verified_at: string | null;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          provider: string;
          provider_verification_id?: string | null;
          status?: "unverified" | "pending" | "verified" | "rejected" | "needs_review";
          verified_name?: string | null;
          country_code?: string | null;
          submitted_at?: string | null;
          verified_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          provider?: string;
          provider_verification_id?: string | null;
          status?: "unverified" | "pending" | "verified" | "rejected" | "needs_review";
          verified_name?: string | null;
          country_code?: string | null;
          submitted_at?: string | null;
          verified_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      identity_webhook_events: {
        Row: {
          id: string;
          event_id: string;
          provider: string;
          event_name: string;
          inquiry_id: string | null;
          user_id: string | null;
          status: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          provider?: string;
          event_name: string;
          inquiry_id?: string | null;
          user_id?: string | null;
          status?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          event_id?: string;
          provider?: string;
          event_name?: string;
          inquiry_id?: string | null;
          user_id?: string | null;
          status?: string | null;
          created_at?: string;
        };
      };
      verification_audit_events: {
        Row: {
          id: string;
          user_id: string;
          skill_id: string | null;
          assessment_attempt_id: string | null;
          certificate_id: string | null;
          event_type: string;
          event_at: string;
          metadata_safe: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          skill_id?: string | null;
          assessment_attempt_id?: string | null;
          certificate_id?: string | null;
          event_type: string;
          event_at?: string;
          metadata_safe?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          skill_id?: string | null;
          assessment_attempt_id?: string | null;
          certificate_id?: string | null;
          event_type?: string;
          event_at?: string;
          metadata_safe?: Json;
          created_at?: string;
        };
      };
      partner_api_keys: {
        Row: {
          id: string;
          partner_name: string;
          key_hash: string;
          created_at: string;
          expires_at: string | null;
          revoked_at: string | null;
          last_used_at: string | null;
        };
        Insert: {
          id?: string;
          partner_name: string;
          key_hash: string;
          created_at?: string;
          expires_at?: string | null;
          revoked_at?: string | null;
          last_used_at?: string | null;
        };
        Update: {
          id?: string;
          partner_name?: string;
          key_hash?: string;
          created_at?: string;
          expires_at?: string | null;
          revoked_at?: string | null;
          last_used_at?: string | null;
        };
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      skill_verification_status: "unverified" | "supported" | "pending" | "verified";
    };
  };
}

// Domain helper types
export type SkillVerificationStatus = "unverified" | "supported" | "pending" | "verified";

export type SkillEvidenceRow = Database["public"]["Tables"]["skill_evidence"]["Row"];
export type ProviderEvidenceRow = Database["public"]["Tables"]["provider_evidence"]["Row"];
export type SkillRow = Database["public"]["Tables"]["skills"]["Row"];
export type AssessmentRow = Database["public"]["Tables"]["assessments"]["Row"];
export type AssessmentAttemptRow = Database["public"]["Tables"]["assessment_attempts"]["Row"];
export type CertificateRow = Database["public"]["Tables"]["certificates"]["Row"];
export type IdentityVerificationRow = Database["public"]["Tables"]["identity_verifications"]["Row"];
export type IdentityWebhookEventRow = Database["public"]["Tables"]["identity_webhook_events"]["Row"];
export type VerificationAuditEventRow = Database["public"]["Tables"]["verification_audit_events"]["Row"];
export type PartnerApiKeyRow = Database["public"]["Tables"]["partner_api_keys"]["Row"];

export type VerificationEventType =
  | "identity_verified"
  | "assessment_started"
  | "assessment_completed"
  | "assessment_passed"
  | "assessment_failed"
  | "project_proof_submitted"
  | "project_evaluated"
  | "skill_verified"
  | "certificate_issued";

export interface SkillVerificationTimelineItem {
  eventType: VerificationEventType | string;
  label: string;
  timestamp: string;
  description: string;
}

export interface SkillVerificationEvidenceDTO {
  skillId: string;
  skillName: string;
  category: string;
  skillStatus: SkillVerificationStatus;
  verifiedAt: string | null;
  finalScore: number | null;
  integrityStatus: "valid" | "INTEGRITY_REVIEW_REQUIRED";
  integrityWarnings: string[];
  identity: {
    status: "unverified" | "pending" | "verified" | "rejected" | "needs_review";
    verified: boolean;
    verifiedAt: string | null;
    provider: string;
  };
  assessment: {
    attemptId: string | null;
    status: string | null;
    startedAt: string | null;
    completedAt: string | null;
    mcqScore: number | null;
    criticalPassed: boolean | null;
  } | null;
  projectProof: {
    submitted: boolean;
    submittedAt: string | null;
    projectTitle: string | null;
    projectUrl: string | null;
    evidenceType: string | null;
  } | null;
  evaluation: {
    status: "verified" | "rejected" | "pending_project" | "failed_mcq" | "none";
    score: number | null;
    evaluatedAt: string | null;
    confidence: number | null;
    skillRelevanceScore: number | null;
  } | null;
  certificate: {
    issued: boolean;
    id: string | null;
    certificateNumber: string | null;
    issuedAt: string | null;
    isValid: boolean | null;
  } | null;
  timeline: SkillVerificationTimelineItem[];
}

export interface SkillVerificationEvidenceResult {
  success: boolean;
  error: string | null;
  data: SkillVerificationEvidenceDTO | null;
}

export interface SkillEvidenceLink {
  id: string;
  skillId: string;
  evidenceId: string;
  linkType: "auto" | "manual";
  relevanceScore: number;
  confidence: "high" | "medium" | "low";
  metadata: {
    confidence?: string;
    score?: number;
    reasons?: string[];
    matched_fields?: string[];
    linked_at?: string;
    [key: string]: unknown;
  };
  createdAt: string;
  evidence?: ProviderEvidenceRow;
}

export interface UserSkillWithEvidence extends SkillRow {
  evidenceCount: number;
  evidenceLinks?: SkillEvidenceLink[];
  assessmentStatus?: "none" | "pending" | "passed" | "failed";
}

export interface EvidenceWithSkills extends ProviderEvidenceRow {
  linkedSkills?: Array<{
    id: string;
    skillId: string;
    skillName: string;
    category: string;
    linkType: "auto" | "manual";
    confidence: string;
  }>;
}

// Phase 4 Assessment Domain Types
export interface CompetencyArea {
  id: string;
  name: string;
  weight: number; // percentage (sums to 100)
  description: string;
  critical: boolean; // if true, must pass minimum threshold (e.g. 60%)
}

export interface QuestionOption {
  id: string; // "a", "b", "c", "d"
  text: string;
}

export type QuestionDifficulty = "foundational" | "intermediate" | "advanced" | "expert";
export type QuestionType =
  | "multiple_choice"
  | "code_reasoning"
  | "debugging_scenario"
  | "output_prediction"
  | "architecture_decision"
  | "practical_scenario";

export interface AssessmentQuestion {
  id: string; // "q1", "q2", etc.
  type: QuestionType;
  competency: string; // matches CompetencyArea.id
  difficulty: QuestionDifficulty;
  question: string;
  code_snippet?: string | null;
  options: QuestionOption[]; // exactly 4 options
  weight: number; // score weight e.g. 10
  fingerprint: string; // unique hash to detect/reject repetition
}

export interface QuestionGradingKey {
  question_id: string;
  correct_option_id: string; // "a", "b", "c", or "d"
  explanation: string;
  expected_reasoning?: string;
}

export interface ProjectProofSubmission {
  project_title: string;
  project_description: string;
  project_url: string;
  evidence_type?: "github_repo" | "live_demo" | "code_sample" | "other";
  submitted_at?: string;
}

export interface ProjectProofVerificationResult {
  verified: boolean;
  confidence: number;
  skill_relevance_score: number;
  technical_quality_score: number;
  evidence_score: number;
  overall_project_score: number;
  reasoning: string;
  red_flags: string[];
}

export interface AssessmentEvaluation {
  score: number; // 0-100 (MCQ score)
  competency_scores: Record<string, number>; // competency_id -> percentage
  passed: boolean; // MCQ passed
  confidence: number;
  critical_passed: boolean;
  reasoning: string;
  feedback?: string;
  correct_count?: number;
  total_questions?: number;
  verification_decision?: "pending_project" | "verified" | "rejected" | "failed_mcq";
  project_proof?: ProjectProofSubmission;
  project_verification?: ProjectProofVerificationResult;
  final_verification_score?: number;
  generation_type?: "AI_GENERATED" | "DETERMINISTIC_FALLBACK";
  provider_used?: string;
  model_used?: string;
}

export interface SanitizedAssessmentAttempt {
  id: string;
  skillId: string;
  skillName: string;
  category: string;
  assessmentId: string;
  status: "in_progress" | "submitted" | "passed" | "failed" | "expired";
  score: number | null;
  competency_scores: Record<string, number>;
  questions: AssessmentQuestion[]; // questions without grading keys
  submitted_answers: Record<string, string>;
  started_at: string;
  expires_at: string;
  duration_minutes: number;
  remaining_seconds: number;
  seed: string;
  evaluation?: AssessmentEvaluation;
}

/**
 * Sanitized public DTO for Public Proof Profile view (/proof/[username]).
 * Contains STRICTLY whitelisted public fields only.
 * NEVER includes email, user_id, assessment_attempt IDs, grading_manifests,
 * answer keys, AI prompts, or red_flags.
 */
export interface PublicVerifiedSkill {
  name: string;
  category: string;
  finalScore: number;
  mcqScore: number;
  projectScore: number;
  projectTitle: string;
  projectDescription: string;
  projectUrl: string;
  evidenceType: string;
  verifiedAt: string;
  /** Public certificate number, if a valid certificate has been issued. */
  certificateNumber: string | null;
}

export interface PublicProofProfile {
  username: string;
  fullName: string;
  headline: string;
  bio: string;
  isPublic: boolean;
  isOwner: boolean;
  verifiedSkills: PublicVerifiedSkill[];
}

/**
 * Sanitized DTO for certificate issuance result / display.
 * Contains whitelisted fields only; no internal grading manifests,
 * raw prompts, red_flags, or answer keys.
 */
export interface IssuedCertificateDTO {
  id: string;
  certificateNumber: string;
  skillName: string;
  finalScore: number;
  issueDate: string;
}

export type CertificateIssuanceResult =
  | {
      success: true;
      certificate: IssuedCertificateDTO;
    }
  | {
      success: false;
      error: string;
    };

/**
 * Sanitized DTO for user certificates displayed on the Certificates dashboard.
 * Contains only presentation-needed fields.
 * NEVER includes user_id, attempt_id, grading_manifests, raw AI data, or OAuth secrets.
 */
export interface UserCertificateDTO {
  id: string;
  certificateNumber: string;
  skillName: string;
  category: string;
  finalScore: number;
  mcqScore: number;
  projectScore: number;
  projectTitle: string | null;
  projectDescription: string | null;
  projectUrl: string | null;
  evidenceType: string | null;
  issueDate: string;
  isValid: boolean;
  recipientName?: string;
}

export type GetUserCertificatesResult =
  | {
      success: true;
      data: UserCertificateDTO[];
      error: null;
    }
  | {
      success: false;
      data: [];
      error: string;
    };

/**
 * Strictly sanitized public DTO for Public Certificate Verification (/certificates/[certificateNumber]).
 * Exposes ONLY verified credential attributes for public inspection.
 * NEVER includes user_id, attempt_id, database ID, email, grading keys,
 * raw prompts, raw AI responses, red_flags, or OAuth tokens.
 */
export interface PublicCertificateDTO {
  certificateNumber: string;
  recipientName: string;
  skillName: string;
  category: string;
  finalScore: number;
  mcqScore: number;
  projectScore: number;
  projectTitle: string | null;
  projectDescription: string | null;
  projectUrl: string | null;
  evidenceType: string | null;
  issueDate: string;
  isValid: boolean;
}

export interface PublicCertificateResult {
  success: boolean;
  status: "valid" | "revoked" | "not_found" | "error";
  certificate: PublicCertificateDTO | null;
  error: string | null;
}
