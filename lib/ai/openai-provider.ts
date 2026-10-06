import OpenAI from "openai";
import {
  AssessmentProvider,
  GenerateAssessmentParams,
  GeneratedAssessmentResult,
} from "./assessment-provider";
import {
  RawAIQuestion,
  RawAIResponse,
  validateAndNormalizeQuestions,
} from "./gemini-provider";
import { calculateCompetencyDistribution } from "./openrouter-provider";
import { evaluateProjectProofFallback } from "./fallback-bank";

export const DEFAULT_OPENAI_MODEL = "gpt-6-luna";

export class OpenAIAssessmentProvider implements AssessmentProvider {
  name = "openai";

  private getModelName(): string {
    return process.env.OPENAI_ASSESSMENT_MODEL || DEFAULT_OPENAI_MODEL;
  }

  private getClient(): OpenAI {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      throw new Error(
        "OPENAI_API_KEY is not configured in the server environment (.env.local). " +
        "Please set OPENAI_API_KEY in .env.local and restart the server."
      );
    }
    return new OpenAI({
      apiKey: apiKey.trim(),
    });
  }

  async generateAssessment(
    params: GenerateAssessmentParams
  ): Promise<GeneratedAssessmentResult> {
    const modelName = this.getModelName();
    const openai = this.getClient();
    const questionCount = params.questionCount || 20;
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

    console.info(
      `[OpenAIAssessment] model=${modelName} status=calling questionCount=${questionCount}`
    );

    const response = await openai.responses.create({
      model: modelName,
      instructions: systemPrompt,
      input: userPrompt,
      temperature: 0.3,
      text: {
        format: {
          type: "json_schema",
          name: "assessment_generation",
          strict: true,
          schema: {
            type: "object",
            properties: {
              questions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    type: { type: "string" },
                    competency: { type: "string" },
                    difficulty: { type: "string" },
                    question: { type: "string" },
                    code_snippet: { type: ["string", "null"] },
                    options: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          text: { type: "string" },
                        },
                        required: ["id", "text"],
                        additionalProperties: false,
                      },
                    },
                    correct_answer: { type: "string" },
                    explanation: { type: "string" },
                  },
                  required: [
                    "id",
                    "type",
                    "competency",
                    "difficulty",
                    "question",
                    "code_snippet",
                    "options",
                    "correct_answer",
                    "explanation",
                  ],
                  additionalProperties: false,
                },
              },
            },
            required: ["questions"],
            additionalProperties: false,
          },
        },
      },
    });

    const responseText = response.output_text;
    if (!responseText || !responseText.trim()) {
      throw new Error("OpenAI API returned an empty response text.");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(responseText.trim());
    } catch (parseErr) {
      throw new Error(
        `Failed to parse OpenAI response as JSON: ${
          parseErr instanceof Error ? parseErr.message : String(parseErr)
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
        `OpenAI assessment generation validation failed. Reason: ${validation.reason}. Detail: ${validation.detail}`
      );
    }

    console.info(
      `[OpenAIAssessment] model=${validation.modelUsed} status=200 questionCount=${validation.questions.length} validation=passed`
    );

    return {
      questions: validation.questions,
      gradingManifest: validation.gradingManifest,
      fingerprints: validation.fingerprints,
      providerUsed: "openai",
      modelUsed: validation.modelUsed,
      generationType: "AI_GENERATED",
    };
  }

  async evaluateProjectProof(params: {
    skillName: string;
    category: string;
    projectTitle: string;
    projectDescription: string;
    projectUrl: string;
    evidenceType?: string;
  }) {
    return evaluateProjectProofFallback(params);
  }
}
