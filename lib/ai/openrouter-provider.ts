import {
  AssessmentQuestion,
  QuestionGradingKey,
  QuestionDifficulty,
  QuestionType,
  ProjectProofVerificationResult,
  CompetencyArea,
} from "@/types/database";
import {
  AssessmentProvider,
  GenerateAssessmentParams,
  GeneratedAssessmentResult,
} from "./assessment-provider";
import {
  computeQuestionFingerprint,
  evaluateProjectProofFallback,
} from "./fallback-bank";

export const PRIMARY_OPENROUTER_MODEL = "google/gemma-4-26b-a4b-it:free";
/**
 * Ordered fallback models for OpenRouter native routing.
 * All IDs confirmed against live OpenRouter /api/v1/models (2026-09-13).
 * OpenRouter will try these in order when the primary model returns 429 / unavailable.
 */
export const FALLBACK_OPENROUTER_MODELS: string[] = [
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3-super-120b-a12b:free",
];
/** Full ordered list used in the `models` array field of every OR request. */
export const OPENROUTER_MODELS_LIST: string[] = [
  PRIMARY_OPENROUTER_MODEL,
  ...FALLBACK_OPENROUTER_MODELS,
];
export const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

interface RawAIOption {
  id?: string;
  text: string;
}

interface RawAIQuestion {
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

interface RawAIResponse {
  questions: RawAIQuestion[];
  modelUsed: string;
}

interface ValidationSuccess {
  success: true;
  questions: AssessmentQuestion[];
  gradingManifest: Record<string, QuestionGradingKey>;
  fingerprints: string[];
  modelUsed: string;
}

interface ValidationFailure {
  success: false;
  reason:
    | "invalid_json"
    | "wrong_question_count"
    | "invalid_question_text"
    | "invalid_competency"
    | "competency_distribution_mismatch"
    | "invalid_options"
    | "invalid_correct_answer"
    | "duplicate_question"
    | "invalid_explanation"
    | "primary_rate_limited"
    | "all_openrouter_models_failed";
  detail: string;
}

type ValidationResult = ValidationSuccess | ValidationFailure;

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

/**
 * Distributes total questions evenly and deterministically across all competency areas.
 * For N competencies and Total questions:
 * - Base = Math.floor(Total / N)
 * - Remainder = Total % N
 * - The first remainder competencies receive (Base + 1) questions, others receive Base.
 * Total always strictly equals totalQuestions.
 */
export function calculateCompetencyDistribution(
  competencies: CompetencyArea[],
  totalQuestions: number = 20
): Record<string, number> {
  const n = competencies.length;
  if (n === 0) return {};

  const base = Math.floor(totalQuestions / n);
  const remainder = totalQuestions % n;
  const distribution: Record<string, number> = {};

  competencies.forEach((comp, idx) => {
    distribution[comp.id] = base + (idx < remainder ? 1 : 0);
  });

  return distribution;
}

/**
 * Extracts and parses JSON from raw LLM output, handling markdown code fences if present.
 */
function parseJsonFromResponse(rawText: string): unknown {
  const trimmed = rawText.trim();

  // 1. Direct JSON parse
  try {
    return JSON.parse(trimmed);
  } catch {
    // Continue to fallback extractors
  }

  // 2. Extract from markdown code fences ```json ... ``` or ``` ... ```
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch && codeBlockMatch[1]) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {
      // Continue to bracket extractor
    }
  }

  // 3. Extract outermost JSON object { ... }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch {
      // Failed to parse
    }
  }

  throw new Error("Failed to extract valid JSON from OpenRouter model response.");
}

export class OpenRouterAssessmentProvider implements AssessmentProvider {
  name = "openrouter";
  private primaryModel = PRIMARY_OPENROUTER_MODEL;
  private modelsList = OPENROUTER_MODELS_LIST;
  private endpoint = OPENROUTER_API_URL;

  async generateAssessment(params: GenerateAssessmentParams): Promise<GeneratedAssessmentResult> {
    const apiKey = process.env.OPENROUTER_API_KEY;

    // Strict verification: OpenRouter is the sole generation source.
    if (!apiKey || !apiKey.trim()) {
      console.error(
        `[OpenRouterAssessment] model=${this.primaryModel} status=missing_key validation=unattempted reason=missing_api_key`
      );
      throw new Error(
        "OPENROUTER_API_KEY is not configured in the server environment (.env.local). " +
          "Please set OPENROUTER_API_KEY in .env.local and restart the server."
      );
    }

    const questionCount = params.questionCount || 20;
    // Retry up to the number of configured models (3) so that if a model returns
    // an invalid question count or malformed response at HTTP 200, the next model
    // in the fallback array is prioritized on the subsequent attempt.
    const maxRetries = this.modelsList.length;
    let lastReason = "unknown_error";
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      // Prioritize the next model on subsequent attempts while keeping the full fallback list
      const candidateModels = [
        ...this.modelsList.slice((attempt - 1) % this.modelsList.length),
        ...this.modelsList.slice(0, (attempt - 1) % this.modelsList.length),
      ];

      try {
        console.info(
          `[OpenRouterAssessment] models=${JSON.stringify(candidateModels)} attempt=${attempt} status=calling questionCount=${questionCount}`
        );

        const rawResponse = await this.executeChatCompletion(
          apiKey,
          params,
          attempt,
          questionCount,
          candidateModels
        );
        const validation = this.validateAndNormalizeQuestions(rawResponse, params, questionCount);

        if (validation.success) {
          console.info(
            `[OpenRouterAssessment] model=${validation.modelUsed} attempt=${attempt} status=200 questionCount=${validation.questions.length} validation=passed`
          );
          return {
            questions: validation.questions,
            gradingManifest: validation.gradingManifest,
            fingerprints: validation.fingerprints,
            providerUsed: "openrouter",
            modelUsed: validation.modelUsed,
            generationType: "AI_GENERATED",
          };
        }

        lastReason = validation.reason;
        console.warn(
          `[OpenRouterAssessment] model=${rawResponse.modelUsed} attempt=${attempt} status=200 questionCount=${
            Array.isArray(rawResponse?.questions) ? rawResponse.questions.length : 0
          } validation=failed reason=${validation.reason} detail="${validation.detail}"`
        );
      } catch (err: unknown) {
        lastError = err instanceof Error ? err : new Error(String(err));
        const errMsg = lastError.message;
        const is429 = errMsg.includes("429") || errMsg.includes("rate_limit");
        const isTimeout =
          (lastError instanceof Error && lastError.name === "AbortError") ||
          errMsg.toLowerCase().includes("timeout") ||
          errMsg.toLowerCase().includes("aborted");

        lastReason = is429
          ? "all_openrouter_models_failed"
          : isTimeout
          ? "timeout"
          : errMsg.includes("HTTP")
          ? "http_error"
          : "network_error";

        console.warn(
          `[OpenRouterAssessment] attempt=${attempt} status=error reason=${lastReason} error="${lastError.message}"`
        );

        // If OpenRouter itself returned 429 it means ALL models in the `models` array are
        // rate-limited / unavailable simultaneously. Retrying the identical request will
        // produce the same result — stop immediately and surface the error.
        if (is429) break;
      }
    }

    console.error(
      `[OpenRouterAssessment] status=failed reason=${lastReason} primaryModel=${this.primaryModel} fallbackModels=${JSON.stringify(FALLBACK_OPENROUTER_MODELS)}`
    );

    // NEVER silently fall back to the deterministic question bank.
    throw new Error(
      `OpenRouter assessment generation failed after all configured model fallbacks. Reason: ${lastReason}. ${
        lastError ? lastError.message : ""
      }`.trim()
    );
  }


  /**
   * Executes a single OpenRouter chat completion request using the `models` array
   * for native model-level fallback routing.
   *
   * OpenRouter will try models in order: primary → fallback[0] → fallback[1] → …
   * A single HTTP 429 from this call means ALL listed models are unavailable.
   * Do NOT retry on 429 at the application level.
   */
  private async executeChatCompletion(
    apiKey: string,
    params: GenerateAssessmentParams,
    attemptNumber: number,
    questionCount: number,
    candidateModels: string[] = this.modelsList
  ): Promise<RawAIResponse> {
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
Return ONLY valid JSON conforming to the requested schema. Do not output markdown commentary or conversational text.`;

    const userPrompt = `Generate a cryptographically unique, professional ${questionCount}-question multiple-choice competency benchmark for:
Skill: "${blueprint.skillName}"
Category: "${blueprint.category}"
Attempt Seed: "${seed}" (Variation salt #${attemptNumber})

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
- Do NOT omit any question. The output must have EXACTLY ${questionCount} questions.

JSON SCHEMA REQUIREMENT:
{
  "questions": [
    {
      "id": "q1",
      "type": "code_reasoning | debugging_scenario | architecture_decision | output_prediction | multiple_choice",
      "competency": "exact_competency_id_from_above",
      "difficulty": "foundational | intermediate | advanced | expert",
      "question": "Clear scenario prompt (at least 15 characters)...",
      "code_snippet": "optional realistic code or null",
      "options": [
        { "id": "a", "text": "First option description" },
        { "id": "b", "text": "Second option description" },
        { "id": "c", "text": "Third option description" },
        { "id": "d", "text": "Fourth option description" }
      ],
      "correct_answer": "a",
      "explanation": "Concise 1-2 sentence technical explanation."
    }
  ]
}

Generate EXACTLY ${questionCount} questions meeting every competency allocation. The "questions" array in the returned JSON must contain exactly ${questionCount} question items (from q1 to q${questionCount}). Output ONLY the raw JSON object.`;

    const startTime = Date.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90000); // 90s timeout

    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
          "HTTP-Referer": "https://skiillproof.com",
          "X-Title": "SkillProof Assessment Engine",
        },
        body: JSON.stringify({
          // Use `models` array ONLY (not `model`) for OpenRouter native fallback routing.
          // OpenRouter will try each model in order; if the primary is 429-rate-limited
          // it transparently continues to the next model in the list within this request.
          models: candidateModels,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.3,
          max_tokens: 4096,
          response_format: { type: "json_object" },
        }),
        signal: controller.signal,
      });

      const elapsedMs = Date.now() - startTime;

      if (!response.ok) {
        console.info(
          `[OpenRouterAssessmentDiag] attempt=${attemptNumber} candidateModels=${JSON.stringify(
            candidateModels
          )} httpStatus=${response.status} elapsedMs=${elapsedMs}`
        );
        const errorText = await response.text();
        throw new Error(`OpenRouter API error (HTTP ${response.status}): ${errorText.slice(0, 200)}`);
      }

      const data = await response.json();
      const actualModelUsed = (data?.model as string) || this.primaryModel;
      const finishReason = (data?.choices?.[0]?.finish_reason as string) || "unknown";

      console.info(
        `[OpenRouterAssessmentDiag] attempt=${attemptNumber} candidateModels=${JSON.stringify(
          candidateModels
        )} httpStatus=${response.status} model=${actualModelUsed} finish_reason=${finishReason} elapsedMs=${elapsedMs}`
      );

      const rawContent = data?.choices?.[0]?.message?.content;

      if (!rawContent || typeof rawContent !== "string") {
        throw new Error("Empty or invalid content in OpenRouter response");
      }

      const parsed = parseJsonFromResponse(rawContent);
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Model response did not evaluate to a JSON object");
      }

      const rawQuestions = (parsed as { questions?: RawAIQuestion[] }).questions || [];

      return {
        questions: rawQuestions,
        modelUsed: actualModelUsed,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private validateAndNormalizeQuestions(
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

    // Multi-key robust competency lookup
    const validCompetencies = new Map<string, string>(); // normalized input -> canonical comp.id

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

      // 1. Validate question prompt
      if (!q.question || typeof q.question !== "string" || q.question.trim().length < 15) {
        return {
          success: false,
          reason: "invalid_question_text",
          detail: `Question ${i + 1} text is too short or empty.`,
        };
      }

      // 2. Validate & normalize competency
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

      // 3. Difficulty
      const rawDiff = (q.difficulty || "").toLowerCase().trim() as QuestionDifficulty;
      const difficulty: QuestionDifficulty = VALID_DIFFICULTIES.has(rawDiff)
        ? rawDiff
        : "intermediate";

      // 4. Type
      const rawType = (q.type || "").toLowerCase().trim() as QuestionType;
      const type: QuestionType = VALID_TYPES.has(rawType)
        ? rawType
        : "multiple_choice";

      // 5. Options validation: Exactly 4 non-empty options
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        return {
          success: false,
          reason: "invalid_options",
          detail: `Question ${i + 1} has ${Array.isArray(q.options) ? q.options.length : 0} options instead of 4.`,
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

      // 6. Correct option / answer ID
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

      // 7. Explanation
      if (!q.explanation || typeof q.explanation !== "string" || q.explanation.trim().length < 5) {
        return {
          success: false,
          reason: "invalid_explanation",
          detail: `Question ${i + 1} is missing a valid technical explanation.`,
        };
      }

      // 8. Fingerprint & Hard duplicate prevention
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

      // 9. Standardize client-safe options (zero answers)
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

      // 10. Server-only grading manifest
      gradingManifest[qId] = {
        question_id: qId,
        correct_option_id: normalizedCorrectId,
        explanation: q.explanation.trim(),
      };
    }

    // 11. Strict competency balance verification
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
    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey || !apiKey.trim()) {
      return evaluateProjectProofFallback(params);
    }

    try {
      const prompt = `You are an expert technical assessor for SkillProof.
Evaluate whether the following project proof submission genuinely demonstrates the declared skill competency.

Assessed Skill: "${params.skillName}" (${params.category})
Submitted Project Title: "${params.projectTitle}"
Project Description: "${params.projectDescription}"
Project URL / Link: "${params.projectUrl}"
Evidence Type: "${params.evidenceType || "other"}"

Return ONLY a strict JSON object with NO markdown wrapping:
{
  "verified": boolean (true if project genuinely demonstrates real skill usage without red flags),
  "confidence": number between 0.0 and 1.0,
  "skill_relevance_score": number between 0 and 100,
  "technical_quality_score": number between 0 and 100,
  "evidence_score": number between 0 and 100,
  "overall_project_score": number between 0 and 100,
  "reasoning": "Detailed breakdown of why project proves or fails to prove competency in ${params.skillName}",
  "red_flags": ["list of concerns such as broken URL, generic claims, placeholder text"]
}`;

      const res = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
          "HTTP-Referer": "https://skiillproof.com",
          "X-Title": "SkillProof Assessment Engine",
        },
        body: JSON.stringify({
          // Use `models` array for native OR fallback routing (consistent with assessment generation).
          models: this.modelsList,
          messages: [
            {
              role: "system",
              content: "You are an automated code and project verification system. Output only raw JSON.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.2,
          response_format: { type: "json_object" },
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const content = json?.choices?.[0]?.message?.content;
        if (content) {
          const parsed = parseJsonFromResponse(content) as Record<string, unknown>;
          if (parsed && typeof parsed.verified === "boolean") {
            return {
              verified: Boolean(parsed.verified),
              confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.85,
              skill_relevance_score:
                typeof parsed.skill_relevance_score === "number" ? parsed.skill_relevance_score : 75,
              technical_quality_score:
                typeof parsed.technical_quality_score === "number" ? parsed.technical_quality_score : 75,
              evidence_score:
                typeof parsed.evidence_score === "number" ? parsed.evidence_score : 75,
              overall_project_score:
                typeof parsed.overall_project_score === "number" ? parsed.overall_project_score : 75,
              reasoning:
                typeof parsed.reasoning === "string" ? parsed.reasoning : "Project evaluation complete.",
              red_flags: Array.isArray(parsed.red_flags)
                ? (parsed.red_flags as string[])
                : [],
            };
          }
        }
      }
    } catch (err) {
      console.warn(
        "[OpenRouterAssessmentProvider] evaluateProjectProof exception, falling back to heuristic evaluator:",
        err
      );
    }

    return evaluateProjectProofFallback(params);
  }
}
