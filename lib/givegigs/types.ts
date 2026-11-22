/**
 * GiveGigs Partner API — Data Transfer Objects & Interfaces
 *
 * Strict Data Minimization:
 * - Excludes all internal database UUIDs (user_id, attempt_id, id).
 * - Excludes worker emails, authentication tokens, and KYC data.
 * - Excludes internal AI prompts, raw assessment answers, and evaluation scoring manifests.
 */

export interface GiveGigsVerifiedSkillDTO {
  name: string;
  category: string;
  verificationStatus: "verified";
  finalScore: number;
  mcqScore: number;
  projectScore: number;
  projectTitle: string;
  projectDescription: string;
  projectUrl: string | null;
  evidenceType: string;
  verifiedAt: string;
  certificateNumber: string | null;
}

export interface GiveGigsWorkerProfileDTO {
  username: string;
  fullName: string;
  headline: string;
  bio: string;
  verifiedSkills: GiveGigsVerifiedSkillDTO[];
}

export interface GiveGigsProfileResponse {
  success: boolean;
  worker?: GiveGigsWorkerProfileDTO;
  error?: string;
  message?: string;
}

export interface GiveGigsCertificateDTO {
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
  status: "valid";
}

export interface GiveGigsCertificateResponse {
  success: boolean;
  certificate?: GiveGigsCertificateDTO;
  error?: string;
  message?: string;
}

export interface PartnerAuthSuccess {
  authenticated: true;
  partnerName: string;
  keyHash: string;
  keyId: string;
}

export interface PartnerAuthFailure {
  authenticated: false;
  statusCode: 401;
  error: string;
  message: string;
}

export type PartnerAuthResult = PartnerAuthSuccess | PartnerAuthFailure;
