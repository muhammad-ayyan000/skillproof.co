import {
  AssessmentQuestion,
  QuestionGradingKey,
  ProjectProofVerificationResult,
} from "@/types/database";
import { SkillBlueprintDefinition } from "./blueprints";
import { OpenRouterAssessmentProvider } from "./openrouter-provider";
import { GeminiAssessmentProvider } from "./gemini-provider";

export interface GenerateAssessmentParams {
  blueprint: SkillBlueprintDefinition;
  seed: string;
  previousFingerprints?: string[];
  weakCompetencies?: string[];
  questionCount?: number;
}

export interface GeneratedAssessmentResult {
  questions: AssessmentQuestion[]; // Client-safe
  gradingManifest: Record<string, QuestionGradingKey>; // Server-only
  fingerprints: string[];
  providerUsed: "gemini" | "openai" | "openrouter" | "curated_fallback";
  modelUsed?: string;
  generationType: "AI_GENERATED" | "DETERMINISTIC_FALLBACK";
}

export interface AssessmentProvider {
  name: string;
  generateAssessment(params: GenerateAssessmentParams): Promise<GeneratedAssessmentResult>;
  evaluateProjectProof(params: {
    skillName: string;
    category: string;
    projectTitle: string;
    projectDescription: string;
    projectUrl: string;
    evidenceType?: string;
  }): Promise<ProjectProofVerificationResult>;
}

/**
 * Returns the configured assessment provider instance.
 * Defaults to GeminiAssessmentProvider (Gemini 3.8 Flash).
 * Can be overridden via AI_ASSESSMENT_PROVIDER env var ("openrouter" | "gemini").
 */
export function getAssessmentProvider(): AssessmentProvider {
  const providerType = process.env.AI_ASSESSMENT_PROVIDER?.toLowerCase().trim();
  if (providerType === "openrouter") {
    return new OpenRouterAssessmentProvider();
  }
  return new GeminiAssessmentProvider();
}

