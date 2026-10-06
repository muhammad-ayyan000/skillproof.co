import { GoogleGenAI, Type } from "@google/genai";
import {
  AssessmentQuestion,
  QuestionGradingKey,
  QuestionDifficulty,
  QuestionType,
  ProjectProofVerificationResult,
} from "@/types/database";
import {
  AssessmentProvider,
  GenerateAssessmentParams,
  GeneratedAssessmentResult,
} from "./assessment-provider";
import {
  computeQuestionFingerprint,
  evaluateProjectProofFallback,
  selectFallbackQuestions,
} from "./fallback-bank";
import { calculateCompetencyDistribution } from "./openrouter-provider";
import { OpenAIAssessmentProvider } from "./openai-provider";

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

export interface RawAIOption {
  id?: string;
  text: string;
}

export interface RawAIQuestion {
  id?: string;
  type?: string;
  competency: string;
  difficulty?: string;
  question: string;
  code_snippet?: string | null;
  options: RawAIOption[];
  correct_option_id?: string;
  correct_answer?: string;
  explanation: string;
  weight?: number;
}

export interface RawAIResponse {
  questions: RawAIQuestion[];
  modelUsed: string;
}

export interface ValidationSuccess {
  success: true;
  questions: AssessmentQuestion[];
  gradingManifest: Record<string, QuestionGradingKey>;
  fingerprints: string[];
  modelUsed: string;
}

export interface ValidationFailure {
  success: false;
  reason: string;
  detail: string;
}

export type ValidationResult = ValidationSuccess | ValidationFailure;

const VALID_TYPES: Set<QuestionType> = new Set<QuestionType>([
  "multiple_choice",
  "code_reasoning",
  "debugging_scenario",
  "output_prediction",
  "architecture_decision",
  "practical_scenario",
]);

const VALID_DIFFICULTIES: Set<QuestionDifficulty> = new Set<QuestionDifficulty>([
  "foundational",
  "intermediate",
  "advanced",
  "expert",
]);

export class GeminiAssessmentProvider implements AssessmentProvider {
  name = "gemini";

  private getModelName(): string {
    return process.env.GEMINI_ASSESSMENT_MODEL || DEFAULT_GEMINI_MODEL;
  }

  private getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      throw new Error(
        "GEMINI_API_KEY is not configured in the server environment (.env.local). " +
        "Please set GEMINI_API_KEY in .env.local and restart the server."
      );
    }
    return new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        // Enable the SDK's built-in p-retry path for transient HTTP errors.
        // Without this, retryOptions is undefined and runFetch() is called
        // once with no retry, so a single 503 causes a hard failure.
        // Only genuinely transient codes are included; permanent client errors
        // (400 Bad Request, 401 Unauthenticated, 403 Forbidden, 404 Not Found)
        // are NOT listed and will fail immediately without retry.
        retryOptions: {
          attempts: 3,          // 1 initial call + 2 retries
          initialDelay: 1.0,    // 1 second before first retry
          maxDelay: 30.0,       // cap backoff at 30 seconds
          httpStatusCodes: [
            408, // Request Timeout
            429, // Too Many Requests / rate-limited
            500, // Internal Server Error
            502, // Bad Gateway
            503, // Service Unavailable / model overloaded
            504, // Gateway Timeout
          ],
        },
      },
    });
  }


  async generateAssessment(
    params: GenerateAssessmentParams
  ): Promise<GeneratedAssessmentResult> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      throw new Error(
        "GEMINI_API_KEY is not configured in the server environment (.env.local). " +
        "Please set GEMINI_API_KEY in .env.local and restart the server."
      );
    }

    const questionCount = params.questionCount || 20;
    const modelName = this.getModelName();
    const ai = this.getClient();

    const { blueprint, seed, previousFingerprints = [], weakCompetencies = [] } = params;

    const distribution = calculateCompetencyDistribution(blueprint.competencies, questionCount);

    const competencyGuidelines = blueprint.competencies
      .map(
        (c) =>
          `- Competency ID: "${c.id}" (${c.name}): Allocate EXACTLY ${distribution[c.id] || 0} questions. Focus: ${c.description} [Critical: ${c.critical}]`
      )
      .join("\n");

    const weakContext =
      weakCompetencies.length > 0
        ? `PRIORITIZE WEAK AREAS: User previously struggled with competencies [${weakCompetencies.join(
          ", "
        )}]. Ensure questions for these competencies assess practical problem-solving and debugging.`
        : "";

    const fingerprintNotice =
      previousFingerprints.length > 0
        ? `AVOID PREVIOUS QUESTION THEMES: Do not generate questions structurally similar to previous attempt hashes: ${previousFingerprints
          .slice(0, 5)
          .join(", ")}.`
        : "";

    const systemPrompt = `You are the Lead Technical Evaluator for SkillProof. You generate rigorous, professional technical skill benchmark assessments.
Every assessment must test real-world developer capability, practical decision-making, debugging, architecture, code reasoning, and tooling.
Keep scenario prompts concise and engineering-focused. Keep each explanation concise (1-2 sentences).
Do NOT generate trivia, vague questions, duplicate questions, or questions with ambiguous answers.
Output MUST strictly conform to the JSON Schema.`;

    const userPrompt = `Generate a cryptographically unique, professional ${questionCount}-question multiple-choice competency benchmark for:
Skill: "${blueprint.skillName}"
Category: "${blueprint.category}"
Attempt Seed: "${seed}"

COMPETENCY DISTRIBUTION REQUIREMENTS (Total must equal EXACTLY ${questionCount} questions):
${competencyGuidelines}

${weakContext}
${fingerprintNotice}

DIFFICULTY DISTRIBUTION ACROSS THE ${questionCount} QUESTIONS:
- Foundational (~20%): Core syntax, baseline principles, language/tool semantics.
- Intermediate (~40%): Practical component/system implementation, common patterns.
- Advanced (~30%): Performance bottlenecks, race conditions, edge-case architectural decisions.
- Expert (~10%): Subtle runtime behaviors, compilation internals, complex failure modes.

QUESTION FORMAT & RIGOR:
- Questions must be concrete, concise engineering scenarios.
- Include short realistic code snippets in "code_snippet" when testing syntax, bugs, or execution behavior (null if not needed).
- Every question MUST have exactly 4 distinct, plausible engineering options with IDs "a", "b", "c", "d".
- Exactly ONE option must be correct.
- Explanations MUST be concise (1–2 sentences) explaining why the correct option is right. Avoid verbose commentary.
- Output EXACTLY ${questionCount} questions meeting every competency allocation.`;

    try {
      console.info(
        `[GeminiAssessment] model=${modelName} status=calling questionCount=${questionCount}`
      );

      const response = await ai.models.generateContent({
        model: modelName,
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.3,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    type: { type: Type.STRING },
                    competency: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    question: { type: Type.STRING },
                    code_snippet: { type: Type.STRING, nullable: true },
                    options: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          text: { type: Type.STRING },
                        },
                        required: ["id", "text"],
                      },
                    },
                    correct_answer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: [
                    "competency",
                    "question",
                    "options",
                    "correct_answer",
                    "explanation",
                  ],
                },
              },
            },
            required: ["questions"],
          },
        },
      });

      const responseText = response.text;
      if (!responseText || !responseText.trim()) {
        throw new Error("Gemini API returned an empty response text.");
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(responseText.trim());
      } catch (parseErr) {
        throw new Error(
          `Failed to parse Gemini response as JSON: ${parseErr instanceof Error ? parseErr.message : String(parseErr)
          }`
        );
      }

      const rawQuestions = (parsed as { questions?: RawAIQuestion[] }).questions || [];
      const rawResponse: RawAIResponse = {
        questions: rawQuestions,
        modelUsed: modelName,
      };

      const validation = validateAndNormalizeQuestions(rawResponse, params, questionCount);

      if (!validation.success) {
        throw new Error(
          `Gemini assessment generation validation failed. Reason: ${validation.reason}. Detail: ${validation.detail}`
        );
      }

      console.info(`[AssessmentAI] provider=gemini status=success`);
      console.info(
        `[GeminiAssessment] model=${validation.modelUsed} status=200 questionCount=${validation.questions.length} validation=passed`
      );

      return {
        questions: validation.questions,
        gradingManifest: validation.gradingManifest,
        fingerprints: validation.fingerprints,
        providerUsed: "gemini",
        modelUsed: validation.modelUsed,
        generationType: "AI_GENERATED",
      };
    } catch (geminiErr: unknown) {
      const geminiErrMsg = geminiErr instanceof Error ? geminiErr.message : String(geminiErr);
      console.error(`[GeminiAssessment] status=failed model=${modelName} error="${geminiErrMsg}"`);
      console.warn(`[AssessmentAI] provider=gemini status=failed fallback=openai`);

      // Fallback 1: OpenAI GPT-6 Luna
      try {
        const openAIProvider = new OpenAIAssessmentProvider();
        const openAIResult = await openAIProvider.generateAssessment(params);
        console.info(
          `[AssessmentAI] provider=openai model=${openAIResult.modelUsed || "gpt-6-luna"} status=success`
        );
        return openAIResult;
      } catch (openAIErr: unknown) {
        const openAIErrMsg = openAIErr instanceof Error ? openAIErr.message : String(openAIErr);
        console.error(`[OpenAIAssessment] status=failed error="${openAIErrMsg}"`);
        console.warn(`[AssessmentAI] provider=openai status=failed fallback=curated`);

        // Fallback 2: Curated Deterministic Question Bank
        try {
          const fallback = selectFallbackQuestions({
            blueprint: params.blueprint,
            seed: params.seed,
            previousFingerprints: params.previousFingerprints,
            questionCount,
          });

          console.info(`[AssessmentAI] provider=curated_fallback status=success`);
          return {
            questions: fallback.questions,
            gradingManifest: fallback.gradingManifest,
            fingerprints: fallback.fingerprints,
            providerUsed: "curated_fallback",
            modelUsed: "curated-fallback-bank",
            generationType: "DETERMINISTIC_FALLBACK",
          };
        } catch (fallbackErr: unknown) {
          const fallbackErrMsg =
            fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
          console.error(
            `[AssessmentAI] provider=curated_fallback status=failed error="${fallbackErrMsg}"`
          );
          throw new Error(
            `All assessment generation methods failed. Gemini: ${geminiErrMsg} | OpenAI: ${openAIErrMsg} | Fallback: ${fallbackErrMsg}`
          );
        }
      }
    }
  }

  validateAndNormalizeQuestions(
    raw: RawAIResponse,
    params: GenerateAssessmentParams,
    expectedCount: number
  ): ValidationResult {
    if (!raw || !Array.isArray(raw.questions)) {
      return {
        success: false,
        reason: "invalid_json",
        detail: "Response missing 'questions' array.",
      };
    }

    if (raw.questions.length !== expectedCount) {
      return {
        success: false,
        reason: "wrong_question_count",
        detail: `Expected ${expectedCount} questions, received ${raw.questions.length}.`,
      };
    }

    const expectedDistribution = calculateCompetencyDistribution(
      params.blueprint.competencies,
      expectedCount
    );

    const validCompetencies = new Map<string, string>();
    params.blueprint.competencies.forEach((c) => {
      const canonical = c.id;
      validCompetencies.set(canonical.toLowerCase().trim(), canonical);
      validCompetencies.set(c.name.toLowerCase().trim(), canonical);
      validCompetencies.set(canonical.replace(/_/g, " ").toLowerCase().trim(), canonical);
      validCompetencies.set(c.name.replace(/ /g, "_").toLowerCase().trim(), canonical);
      validCompetencies.set(canonical.replace(/[^a-z0-9]/gi, "").toLowerCase(), canonical);
      validCompetencies.set(c.name.replace(/[^a-z0-9]/gi, "").toLowerCase(), canonical);
    });

    const previousFps = new Set(params.previousFingerprints || []);
    const attemptFingerprints = new Set<string>();
    const competencyCounts: Record<string, number> = {};

    params.blueprint.competencies.forEach((c) => {
      competencyCounts[c.id] = 0;
    });

    const optionLabels = ["a", "b", "c", "d"];
    const questions: AssessmentQuestion[] = [];
    const gradingManifest: Record<string, QuestionGradingKey> = {};
    const fingerprints: string[] = [];

    for (let i = 0; i < raw.questions.length; i++) {
      const q = raw.questions[i];
      const qId = `q${i + 1}`;

      if (!q.question || typeof q.question !== "string" || q.question.trim().length < 15) {
        return {
          success: false,
          reason: "invalid_question_text",
          detail: `Question ${i + 1} text is too short or empty.`,
        };
      }

      const rawComp = (q.competency || "").toLowerCase().trim();
      const canonicalCompId =
        validCompetencies.get(rawComp) ||
        validCompetencies.get(rawComp.replace(/_/g, " ")) ||
        validCompetencies.get(rawComp.replace(/ /g, "_")) ||
        validCompetencies.get(rawComp.replace(/[^a-z0-9]/gi, ""));

      if (!canonicalCompId) {
        return {
          success: false,
          reason: "invalid_competency",
          detail: `Question ${i + 1} specifies unmapped competency "${q.competency}".`,
        };
      }

      competencyCounts[canonicalCompId] = (competencyCounts[canonicalCompId] || 0) + 1;

      const rawDiff = (q.difficulty || "").toLowerCase().trim() as QuestionDifficulty;
      const difficulty: QuestionDifficulty = VALID_DIFFICULTIES.has(rawDiff)
        ? rawDiff
        : "intermediate";

      const rawType = (q.type || "").toLowerCase().trim() as QuestionType;
      const type: QuestionType = VALID_TYPES.has(rawType)
        ? rawType
        : "multiple_choice";

      if (!Array.isArray(q.options) || q.options.length !== 4) {
        return {
          success: false,
          reason: "invalid_options",
          detail: `Question ${i + 1} has ${Array.isArray(q.options) ? q.options.length : 0
            } options instead of 4.`,
        };
      }

      const validOptions = q.options.every(
        (opt) => opt && typeof opt.text === "string" && opt.text.trim().length > 0
      );
      if (!validOptions) {
        return {
          success: false,
          reason: "invalid_options",
          detail: `Question ${i + 1} contains blank option text.`,
        };
      }

      const rawCorrectId = (q.correct_answer || q.correct_option_id || "").toLowerCase().trim();
      let normalizedCorrectId = "";

      if (optionLabels.includes(rawCorrectId)) {
        normalizedCorrectId = rawCorrectId;
      } else {
        const matchIndex = q.options.findIndex(
          (opt, idx) =>
            optionLabels[idx] === rawCorrectId ||
            opt.id?.toLowerCase().trim() === rawCorrectId ||
            opt.text.trim().toLowerCase() === rawCorrectId
        );
        if (matchIndex !== -1) {
          normalizedCorrectId = optionLabels[matchIndex];
        }
      }

      if (!normalizedCorrectId || !optionLabels.includes(normalizedCorrectId)) {
        return {
          success: false,
          reason: "invalid_correct_answer",
          detail: `Question ${i + 1} has invalid correct_answer: "${rawCorrectId}".`,
        };
      }

      if (!q.explanation || typeof q.explanation !== "string" || q.explanation.trim().length < 5) {
        return {
          success: false,
          reason: "invalid_explanation",
          detail: `Question ${i + 1} is missing a valid technical explanation.`,
        };
      }

      const fp = computeQuestionFingerprint(q.question, q.code_snippet);
      if (previousFps.has(fp) || attemptFingerprints.has(fp)) {
        return {
          success: false,
          reason: "duplicate_question",
          detail: `Question ${i + 1} duplicates an existing question fingerprint (${fp}).`,
        };
      }
      attemptFingerprints.add(fp);
      fingerprints.push(fp);

      const sanitizedOptions = q.options.map((opt, optIndex) => ({
        id: optionLabels[optIndex],
        text: opt.text.trim(),
      }));

      questions.push({
        id: qId,
        type,
        competency: canonicalCompId,
        difficulty,
        question: q.question.trim(),
        code_snippet: q.code_snippet?.trim() || null,
        options: sanitizedOptions,
        weight: q.weight && q.weight > 0 ? q.weight : 10,
        fingerprint: fp,
      });

      gradingManifest[qId] = {
        question_id: qId,
        correct_option_id: normalizedCorrectId,
        explanation: q.explanation.trim(),
      };
    }

    for (const comp of params.blueprint.competencies) {
      const actual = competencyCounts[comp.id] || 0;
      const expected = expectedDistribution[comp.id] || 0;
      if (actual !== expected) {
        return {
          success: false,
          reason: "competency_distribution_mismatch",
          detail: `Competency "${comp.id}" expected ${expected} questions, got ${actual}.`,
        };
      }
    }

    return {
      success: true,
      questions,
      gradingManifest,
      fingerprints,
      modelUsed: raw.modelUsed,
    };
  }

  async evaluateProjectProof(params: {
    skillName: string;
    category: string;
    projectTitle: string;
    projectDescription: string;
    projectUrl: string;
    evidenceType?: string;
  }): Promise<ProjectProofVerificationResult> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      return evaluateProjectProofFallback(params);
    }

    const modelName = this.getModelName();

    try {
      const ai = this.getClient();

      const prompt = `You are an expert technical assessor for SkillProof.
Evaluate whether the following project proof submission genuinely demonstrates the declared skill competency.

Assessed Skill: "${params.skillName}" (${params.category})
Submitted Project Title: "${params.projectTitle}"
Project Description: "${params.projectDescription}"
Project URL / Link: "${params.projectUrl}"
Evidence Type: "${params.evidenceType || "other"}"`;

      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          systemInstruction:
            "You are an automated code and project verification system. Output only raw JSON.",
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verified: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              skill_relevance_score: { type: Type.NUMBER },
              technical_quality_score: { type: Type.NUMBER },
              evidence_score: { type: Type.NUMBER },
              overall_project_score: { type: Type.NUMBER },
              reasoning: { type: Type.STRING },
              red_flags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "verified",
              "confidence",
              "skill_relevance_score",
              "technical_quality_score",
              "evidence_score",
              "overall_project_score",
              "reasoning",
              "red_flags",
            ],
          },
        },
      });

      const responseText = response.text;
      if (responseText && responseText.trim()) {
        const parsed = JSON.parse(responseText.trim()) as Record<string, unknown>;
        if (parsed && typeof parsed.verified === "boolean") {
          return {
            verified: Boolean(parsed.verified),
            confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.85,
            skill_relevance_score:
              typeof parsed.skill_relevance_score === "number"
                ? parsed.skill_relevance_score
                : 75,
            technical_quality_score:
              typeof parsed.technical_quality_score === "number"
                ? parsed.technical_quality_score
                : 75,
            evidence_score:
              typeof parsed.evidence_score === "number" ? parsed.evidence_score : 75,
            overall_project_score:
              typeof parsed.overall_project_score === "number"
                ? parsed.overall_project_score
                : 75,
            reasoning:
              typeof parsed.reasoning === "string"
                ? parsed.reasoning
                : "Project evaluation complete.",
            red_flags: Array.isArray(parsed.red_flags)
              ? (parsed.red_flags as string[])
              : [],
          };
        }
      }
    } catch (err) {
      console.warn(
        "[GeminiAssessmentProvider] evaluateProjectProof exception, falling back to heuristic evaluator:",
        err instanceof Error ? err.message : String(err)
      );
    }

    return evaluateProjectProofFallback(params);
  }
}

export function validateAndNormalizeQuestions(
  raw: RawAIResponse,
  params: GenerateAssessmentParams,
  expectedCount: number
): ValidationResult {
  const provider = new GeminiAssessmentProvider();
  return provider.validateAndNormalizeQuestions(raw, params, expectedCount);
}
