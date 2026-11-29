"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";
import {
  AssessmentEvaluation,
  AssessmentQuestion,
  CompetencyArea,
  QuestionGradingKey,
  SanitizedAssessmentAttempt,
  SkillRow,
  ProjectProofSubmission,
  ProjectProofVerificationResult,
} from "@/types/database";
import { getCompetencyBlueprint } from "@/lib/ai/blueprints";
import { getAssessmentProvider } from "@/lib/ai/assessment-provider";
import { issueCertificate } from "@/lib/actions/certificates";
import { requireVerifiedIdentity } from "@/lib/identity";
import { recordVerificationAuditEvent } from "@/lib/audit/verification-audit";
import { sanitizeEvidenceUrl } from "@/lib/givegigs/url-sanitizer";

export interface ActionResult<T = unknown> {
  error: string | null;
  success: boolean;
  data?: T;
}

const MAX_DAILY_ATTEMPTS = 4;

/**
 * Checks how many assessment attempts the user has initiated today (UTC day).
 */
export async function getDailyAttemptCount(userId: string): Promise<number> {
  const supabase = createServerSupabaseClient();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const { count, error } = await supabase
    .from("assessment_attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", startOfDay.toISOString());

  if (error) {
    console.warn("[getDailyAttemptCount] Warning:", error.message);
    return 0;
  }

  return count || 0;
}

/**
 * Retrieves all available assessments and benchmarks for the user's declared skills.
 */
export async function getAvailableAssessments(): Promise<{
  skillsWithAssessments: Array<{
    skill: SkillRow;
    blueprint: ReturnType<typeof getCompetencyBlueprint>;
    status: string;
    score: number | null;
    evidenceCount: number;
    activeAttemptId?: string;
    cooldownRemainingMinutes?: number;
    canAttempt: boolean;
    reason?: string;
  }>;
  dailyAttemptsRemaining: number;
}> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { skillsWithAssessments: [], dailyAttemptsRemaining: 0 };
  }

  try {
    const todayAttempts = await getDailyAttemptCount(user.id);
    const dailyAttemptsRemaining = Math.max(0, MAX_DAILY_ATTEMPTS - todayAttempts);

    // 1. Fetch user skills
    const { data: skills } = await supabase
      .from("skills")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (!skills || skills.length === 0) {
      return { skillsWithAssessments: [], dailyAttemptsRemaining };
    }

    const skillIds = skills.map((s: SkillRow) => s.id);

    // 2. Fetch linked evidence counts
    const { data: evidenceLinks } = await supabase
      .from("skill_evidence")
      .select("skill_id")
      .in("skill_id", skillIds)
      .eq("user_id", user.id);

    const evidenceCountMap: Record<string, number> = {};
    if (evidenceLinks) {
      for (const link of evidenceLinks) {
        evidenceCountMap[link.skill_id] = (evidenceCountMap[link.skill_id] || 0) + 1;
      }
    }

    // 3. Fetch user's recent attempts for these skills
    const { data: recentAttempts } = await supabase
      .from("assessment_attempts")
      .select("*")
      .in("skill_id", skillIds)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    const attemptsBySkill: Record<string, typeof recentAttempts> = {};
    if (recentAttempts) {
      for (const att of recentAttempts) {
        if (!attemptsBySkill[att.skill_id]) {
          attemptsBySkill[att.skill_id] = [];
        }
        attemptsBySkill[att.skill_id].push(att);
      }
    }

    const now = Date.now();

    const identityCheck = await requireVerifiedIdentity(user.id);

    const result = skills.map((skill: SkillRow) => {
      const blueprint = getCompetencyBlueprint(skill.name, skill.category);
      const evCount = evidenceCountMap[skill.id] || 0;
      const skillAttempts = attemptsBySkill[skill.id] || [];
      const latestAttempt = skillAttempts[0];

      let activeAttemptId: string | undefined;
      let cooldownRemainingMinutes: number | undefined;
      let canAttempt = true;
      let reason: string | undefined;

      // Identity verification is decoupled while Persona is Coming Soon.
      if (skill.status === "verified") {
        canAttempt = false;
        reason = "Skill is already verified.";
      } else if (dailyAttemptsRemaining <= 0) {
        canAttempt = false;
        reason = `Daily limit reached (${MAX_DAILY_ATTEMPTS} attempts/day).`;
      } else if (latestAttempt && latestAttempt.status === "in_progress") {
        const expiresAt = new Date(latestAttempt.expires_at).getTime();
        if (now < expiresAt) {
          activeAttemptId = latestAttempt.id;
          reason = "Active challenge in progress. Resume to complete.";
        }
      } else if (latestAttempt && latestAttempt.status === "failed" && latestAttempt.submitted_at) {
        const submittedAt = new Date(latestAttempt.submitted_at).getTime();
        const cooldownMs = blueprint.cooldownHours * 60 * 60 * 1000;
        const elapsed = now - submittedAt;
        if (elapsed < cooldownMs) {
          canAttempt = false;
          cooldownRemainingMinutes = Math.ceil((cooldownMs - elapsed) / (60 * 1000));
          reason = `Cooldown active (${cooldownRemainingMinutes}m remaining).`;
        }
      }

      return {
        skill,
        blueprint,
        status: skill.status,
        score: skill.score,
        evidenceCount: evCount,
        activeAttemptId,
        cooldownRemainingMinutes,
        canAttempt,
        reason,
      };
    });

    return { skillsWithAssessments: result, dailyAttemptsRemaining };
  } catch (err) {
    console.error("[getAvailableAssessments] Error:", err);
    return { skillsWithAssessments: [], dailyAttemptsRemaining: 0 };
  }
}

/**
 * Initializes or ensures an assessment definition exists in the catalog for a given skill.
 */
async function ensureAssessmentRecord(
  skillId: string,
  skillName: string,
  category: string
): Promise<string> {
  const adminSupabase = createAdminSupabaseClient();
  const blueprint = getCompetencyBlueprint(skillName, category);

  const { data: existing } = await adminSupabase
    .from("assessments")
    .select("id")
    .ilike("skill_name", skillName.trim())
    .maybeSingle();

  if (existing) {
    return existing.id;
  }

  const { data: created, error } = await adminSupabase
    .from("assessments")
    .insert({
      skill_id: skillId,
      skill_name: skillName.trim(),
      category: category || "Technical Competency",
      assessment_type: "adaptive_mcq",
      title: blueprint.title,
      description: blueprint.description,
      competency_blueprint: blueprint.competencies,
      duration_minutes: blueprint.durationMinutes,
      passing_score: blueprint.passingScore,
      min_critical_competency_score: blueprint.minCriticalScore,
      cooldown_hours: blueprint.cooldownHours,
      difficulty_distribution: blueprint.difficultyDistribution,
      is_active: true,
    })
    .select("id")
    .single();

  if (error || !created) {
    throw new Error(`Failed to initialize assessment catalog entry: ${error?.message}`);
  }

  return created.id;
}

/**
 * Starts a unique, adaptive assessment attempt for the specified skill.
 * Enforces:
 * - Skill ownership
 * - Daily 4-attempt limit
 * - Cooldown window after failure
 * - Non-repetition of previous fingerprints
 * - Prioritization of previous weak competencies
 */
export async function startAssessmentAttempt(
  skillId: string
): Promise<ActionResult<{ attemptId: string }>> {
  // Top-level safety net: any uncaught exception (auth, DB, network, provider)
  // must return a proper ActionResult. If this were to throw instead, Next.js 14
  // resolves the Server Action promise to `undefined` on the client, causing
  // `Cannot read properties of undefined (reading 'error')`.
  try {
    return await _startAssessmentAttemptImpl(skillId);
  } catch (topErr: unknown) {
    const msg = topErr instanceof Error ? topErr.message : "An unexpected error occurred while starting the assessment.";
    console.error("[startAssessmentAttempt] Top-level unhandled exception:", topErr);
    return { error: msg, success: false };
  }
}

async function _startAssessmentAttemptImpl(
  skillId: string
): Promise<ActionResult<{ attemptId: string }>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated.", success: false };
  }

  // 1. Verify Skill Ownership
  const { data: skill, error: skillError } = await supabase
    .from("skills")
    .select("*")
    .eq("id", skillId)
    .eq("user_id", user.id)
    .single();

  if (skillError || !skill) {
    return { error: "Skill not found or access denied.", success: false };
  }

  if (skill.status === "verified") {
    return { error: `Skill '${skill.name}' is already verified.`, success: false };
  }

  // 2. Strict Daily Attempt Limit (4 per calendar day)
  const todayAttempts = await getDailyAttemptCount(user.id);
  if (todayAttempts >= MAX_DAILY_ATTEMPTS) {
    return {
      error: `Daily limit reached (${MAX_DAILY_ATTEMPTS} attempts per calendar day). Please return tomorrow to attempt new assessments.`,
      success: false,
    };
  }

  const blueprint = getCompetencyBlueprint(skill.name, skill.category);
  const now = Date.now();

  // 3. Check for existing active attempt (resume if not expired)
  const { data: existingActive } = await supabase
    .from("assessment_attempts")
    .select("id, expires_at, status")
    .eq("skill_id", skill.id)
    .eq("user_id", user.id)
    .eq("status", "in_progress")
    .maybeSingle();

  if (existingActive) {
    const expiresAt = new Date(existingActive.expires_at).getTime();
    if (now < expiresAt) {
      // Resume current unexpired attempt
      return { error: null, success: true, data: { attemptId: existingActive.id } };
    } else {
      // Mark expired
      await supabase
        .from("assessment_attempts")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("id", existingActive.id)
        .eq("user_id", user.id);
    }
  }

  // 4. Check Cooldown Window
  const { data: lastFailed } = await supabase
    .from("assessment_attempts")
    .select("submitted_at")
    .eq("skill_id", skill.id)
    .eq("user_id", user.id)
    .eq("status", "failed")
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lastFailed && lastFailed.submitted_at) {
    const submittedAt = new Date(lastFailed.submitted_at).getTime();
    const cooldownMs = blueprint.cooldownHours * 60 * 60 * 1000;
    const elapsed = now - submittedAt;
    if (elapsed < cooldownMs) {
      const remainingMinutes = Math.ceil((cooldownMs - elapsed) / (60 * 1000));
      return {
        error: `Assessment cooldown in progress. Please wait ${remainingMinutes} more minute(s) before retrying '${skill.name}'.`,
        success: false,
      };
    }
  }

  // 5. Gather Previous Attempt Context (Weaknesses and Question Fingerprints)
  const { data: pastAttempts } = await supabase
    .from("assessment_attempts")
    .select("question_fingerprints, competency_scores")
    .eq("skill_id", skill.id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(5);

  const previousFingerprints: string[] = [];
  const weakCompetencies: string[] = [];

  if (pastAttempts) {
    for (const att of pastAttempts) {
      if (Array.isArray(att.question_fingerprints)) {
        previousFingerprints.push(...att.question_fingerprints);
      }
      if (att.competency_scores && typeof att.competency_scores === "object") {
        for (const [compKey, scoreVal] of Object.entries(att.competency_scores)) {
          if (typeof scoreVal === "number" && scoreVal < 60 && !weakCompetencies.includes(compKey)) {
            weakCompetencies.push(compKey);
          }
        }
      }
    }
  }

  try {
    // 6. Ensure Assessment Template Record
    const assessmentId = await ensureAssessmentRecord(skill.id, skill.name, skill.category);

    // 7. Generate Cryptographically Strong Random Seed
    const seed = crypto.randomBytes(16).toString("hex");

    // 8. Generate Questions via AI Provider (20-question competency-balanced benchmark)
    const provider = getAssessmentProvider();
    const generated = await provider.generateAssessment({
      blueprint,
      seed,
      previousFingerprints,
      weakCompetencies,
      questionCount: 20,
    });

    // Validate exact 20-question requirement
    if (!generated.questions || generated.questions.length !== 20) {
      throw new Error(
        `Assessment generation failed: expected exactly 20 questions, got ${generated?.questions?.length || 0}`
      );
    }

    const startTime = new Date();
    const expiresTime = new Date(startTime.getTime() + blueprint.durationMinutes * 60 * 1000);

    // 9. Store Attempt in Database
    const { data: newAttempt, error: insertError } = await supabase
      .from("assessment_attempts")
      .insert({
        user_id: user.id,
        skill_id: skill.id,
        assessment_id: assessmentId,
        seed,
        status: "in_progress",
        score: null,
        competency_scores: {},
        generated_questions: generated.questions,
        grading_manifest: generated.gradingManifest,
        question_fingerprints: generated.fingerprints,
        submitted_answers: {},
        evaluation: {
          generation_type: generated.generationType,
          provider_used: generated.providerUsed,
          model_used: generated.modelUsed || "google/gemma-4-26b-a4b-it:free",
        },
        started_at: startTime.toISOString(),
        expires_at: expiresTime.toISOString(),
      })
      .select("id")
      .single();

    if (insertError || !newAttempt) {
      return { error: `Failed to create attempt: ${insertError?.message}`, success: false };
    }

    // 10. Update skill status to 'pending' during assessment lifecycle
    if (skill.status !== "pending") {
      await supabase
        .from("skills")
        .update({ status: "pending", updated_at: new Date().toISOString() })
        .eq("id", skill.id)
        .eq("user_id", user.id);
    }

    // Requirement 9: Record assessment_started audit event
    await recordVerificationAuditEvent({
      userId: user.id,
      skillId: skill.id,
      assessmentAttemptId: newAttempt.id,
      eventType: "assessment_started",
      metadataSafe: {
        skill_name: skill.name,
        category: skill.category,
        duration_minutes: blueprint.durationMinutes,
      },
      client: supabase,
    });

    revalidatePath("/dashboard/skills");
    revalidatePath("/dashboard/assessments");

    return { error: null, success: true, data: { attemptId: newAttempt.id } };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to start assessment.";
    console.error("[startAssessmentAttempt] Exception:", err);
    return { error: msg, success: false };
  }
}


/**
 * Retrieves a client-safe snapshot of an assessment attempt.
 * ZERO correct answers or grading manifests are ever returned to the client.
 */
export async function getAssessmentAttempt(
  attemptId: string
): Promise<ActionResult<SanitizedAssessmentAttempt>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated.", success: false };
  }

  const { data: attempt, error: attemptError } = await supabase
    .from("assessment_attempts")
    .select(`
      id,
      user_id,
      skill_id,
      assessment_id,
      seed,
      status,
      score,
      competency_scores,
      generated_questions,
      submitted_answers,
      started_at,
      expires_at,
      skill:skills(name, category)
    `)
    .eq("id", attemptId)
    .eq("user_id", user.id)
    .single();

  if (attemptError) {
    console.error("[getAssessmentAttempt] Supabase error:", {
      message: attemptError.message,
      details: attemptError.details,
      hint: attemptError.hint,
      code: attemptError.code,
    });

    return {
      error: `Failed to load assessment attempt: ${attemptError.message}`,
      success: false,
    };
  }

  if (!attempt) {
    return { error: "Assessment attempt not found.", success: false };
  }

  const now = Date.now();
  const expiresAtMs = new Date(attempt.expires_at).getTime();
  let status = attempt.status;

  // Check if expired
  if (status === "in_progress" && now > expiresAtMs) {
    status = "expired";
    await supabase
      .from("assessment_attempts")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", attempt.id)
      .eq("user_id", user.id);
  }

  const remainingSeconds = Math.max(0, Math.floor((expiresAtMs - now) / 1000));
  const durationMinutes = Math.round((expiresAtMs - new Date(attempt.started_at).getTime()) / (60 * 1000));

  const skillInfo = (attempt.skill as unknown as { name: string; category: string } | null) || {
    name: "Declared Skill",
    category: "Technical",
  };

  const sanitized: SanitizedAssessmentAttempt = {
    id: attempt.id,
    skillId: attempt.skill_id,
    skillName: skillInfo.name,
    category: skillInfo.category,
    assessmentId: attempt.assessment_id,
    status: status as SanitizedAssessmentAttempt["status"],
    score: attempt.score,
    competency_scores: (attempt.competency_scores as Record<string, number>) || {},
    questions: (attempt.generated_questions as AssessmentQuestion[]) || [],
    submitted_answers: (attempt.submitted_answers as Record<string, string>) || {},
    started_at: attempt.started_at,
    expires_at: attempt.expires_at,
    duration_minutes: durationMinutes,
    remaining_seconds: remainingSeconds,
    seed: attempt.seed,
  };

  return { error: null, success: true, data: sanitized };
}

/**
 * Submits answers for an assessment attempt and calculates objective evaluation server-side.
 * DETERMINISTIC GRADING:
 * - Compares submitted answer IDs strictly against grading_manifest.
 * - Enforces minimum overall score (e.g. 80%) AND minimum critical competency scores (e.g. 60%).
 * - Atomically elevates skill to 'verified' on pass.
 * - Reverts skill to 'supported' (if evidence exists) or 'unverified' on fail.
 */
export async function submitAssessmentAttempt(
  attemptId: string,
  answers: Record<string, string>
): Promise<ActionResult<AssessmentEvaluation>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated.", success: false };
  }

  // 1. Fetch Attempt with Server-Only Grading Manifest
  const { data: attempt, error: attemptError } = await supabase
    .from("assessment_attempts")
    .select(`
      id,
      user_id,
      skill_id,
      assessment_id,
      status,
      expires_at,
      generated_questions,
      grading_manifest,
      skill:skills(id, name, category, status, user_id)
    `)
    .eq("id", attemptId)
    .eq("user_id", user.id)
    .single();

  if (attemptError || !attempt) {
    return { error: "Attempt not found or access denied.", success: false };
  }

  if (attempt.status !== "in_progress") {
    return { error: `This assessment attempt has already been ${attempt.status}.`, success: false };
  }

  const now = Date.now();
  const expiresAtMs = new Date(attempt.expires_at).getTime();

  if (now > expiresAtMs + 10000) {
    // 10s grace period for network latency
    await supabase
      .from("assessment_attempts")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", attempt.id)
      .eq("user_id", user.id);
    return { error: "The assessment time limit has expired.", success: false };
  }

  const skill = attempt.skill as unknown as SkillRow;
  const blueprint = getCompetencyBlueprint(skill.name, skill.category);

  const questions = (attempt.generated_questions as AssessmentQuestion[]) || [];
  const gradingManifest = (attempt.grading_manifest as Record<string, QuestionGradingKey>) || {};

  // 2. Deterministic Scoring
  let totalPointsEarned = 0;
  let maxPossiblePoints = 0;

  const competencyPoints: Record<string, { earned: number; total: number }> = {};

  for (const q of questions) {
    const key = gradingManifest[q.id];
    const weight = q.weight || 10;
    maxPossiblePoints += weight;

    if (!competencyPoints[q.competency]) {
      competencyPoints[q.competency] = { earned: 0, total: 0 };
    }
    competencyPoints[q.competency].total += weight;

    const userAnswer = answers[q.id]?.toLowerCase();
    const correctAnswer = key?.correct_option_id?.toLowerCase();

    if (userAnswer && correctAnswer && userAnswer === correctAnswer) {
      totalPointsEarned += weight;
      competencyPoints[q.competency].earned += weight;
    }
  }

  const finalScore = maxPossiblePoints > 0 ? Math.round((totalPointsEarned / maxPossiblePoints) * 100) : 0;

  const competencyScores: Record<string, number> = {};
  let criticalPassed = true;

  for (const comp of blueprint.competencies) {
    const stats = competencyPoints[comp.id];
    const compScore = stats && stats.total > 0 ? Math.round((stats.earned / stats.total) * 100) : 0;
    competencyScores[comp.id] = compScore;

    if (comp.critical && compScore < blueprint.minCriticalScore) {
      criticalPassed = false;
    }
  }

  // 3. Passing Decision
  const passed = finalScore >= blueprint.passingScore && criticalPassed;

  // Calculate correct question count
  let correctCount = 0;
  for (const q of questions) {
    const key = gradingManifest[q.id];
    if (answers[q.id]?.toLowerCase() && key?.correct_option_id?.toLowerCase() && answers[q.id].toLowerCase() === key.correct_option_id.toLowerCase()) {
      correctCount++;
    }
  }

  const priorEval = (attempt.evaluation as Record<string, unknown>) || {};
  const evaluation: AssessmentEvaluation = {
    ...priorEval,
    score: finalScore,
    competency_scores: competencyScores,
    passed,
    confidence: 1.0,
    critical_passed: criticalPassed,
    correct_count: correctCount,
    total_questions: questions.length,
    verification_decision: passed ? "pending_project" : "failed_mcq",
    reasoning: passed
      ? `MCQ Benchmark passed with an overall score of ${finalScore}%. Project proof submission is now required for full skill verification.`
      : finalScore < blueprint.passingScore
      ? `Overall score (${finalScore}%) is below the required benchmark threshold of ${blueprint.passingScore}%.`
      : `Failed to meet the minimum required competency score (${blueprint.minCriticalScore}%) on one or more critical engineering areas.`,
    feedback: passed
      ? "Benchmark passed! Submit your project proof below to complete full skill verification."
      : "Review the competency breakdown below to target your practice before your next attempt.",
  };

  const completedTime = new Date().toISOString();

  // 4. Update Assessment Attempt Record
  const { error: updateError } = await supabase
    .from("assessment_attempts")
    .update({
      status: passed ? "passed" : "failed",
      score: finalScore,
      competency_scores: competencyScores,
      submitted_answers: answers,
      evaluation,
      submitted_at: completedTime,
      updated_at: completedTime,
    })
    .eq("id", attempt.id)
    .eq("user_id", user.id);

  if (updateError) {
    console.error("[submitAssessmentAttempt] Failed to persist evaluation:", updateError);
    return { error: `Failed to save assessment result: ${updateError.message}`, success: false };
  }

  // 5. Update Skill Status (MCQ pass sets status to 'pending' waiting for Project Proof)
  if (passed) {
    await supabase
      .from("skills")
      .update({
        status: "pending",
        score: finalScore,
        updated_at: completedTime,
      })
      .eq("id", skill.id)
      .eq("user_id", user.id);
  } else {
    // Check remaining evidence count to determine whether to restore to 'supported' or 'unverified'
    const { count } = await supabase
      .from("skill_evidence")
      .select("id", { count: "exact", head: true })
      .eq("skill_id", skill.id)
      .eq("user_id", user.id);

    const targetStatus = count && count > 0 ? "supported" : "unverified";

    await supabase
      .from("skills")
      .update({
        status: targetStatus,
        score: finalScore,
        updated_at: completedTime,
      })
      .eq("id", skill.id)
      .eq("user_id", user.id);
  }

  // Requirement 9: Record assessment completion and outcome audit events
  await recordVerificationAuditEvent({
    userId: user.id,
    skillId: skill.id,
    assessmentAttemptId: attempt.id,
    eventType: "assessment_completed",
    metadataSafe: {
      score: finalScore,
      passed,
      critical_passed: criticalPassed,
    },
    client: supabase,
  });

  await recordVerificationAuditEvent({
    userId: user.id,
    skillId: skill.id,
    assessmentAttemptId: attempt.id,
    eventType: passed ? "assessment_passed" : "assessment_failed",
    metadataSafe: {
      score: finalScore,
      passed,
    },
    client: supabase,
  });

  // Revalidate relevant pages
  revalidatePath("/dashboard/skills");
  revalidatePath("/dashboard/assessments");
  revalidatePath("/dashboard/certificates");
  revalidatePath("/dashboard");

  return { error: null, success: true, data: evaluation };
}

/**
 * Submits project proof evidence for an attempt that has passed the MCQ benchmark.
 * Evaluates evidence via AI (OpenRouter or fallback), calculates a weighted final score (60% MCQ + 40% Project Proof),
 * and updates skill status to 'verified' if verification rules are satisfied.
 */
export async function submitProjectProof(
  attemptId: string,
  proof: ProjectProofSubmission
): Promise<ActionResult<AssessmentEvaluation>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated.", success: false };
  }

  if (!proof.project_title?.trim() || proof.project_title.trim().length < 2) {
    return { error: "Please provide a valid project title.", success: false };
  }

  // Reject project titles containing URL schemes or www. links
  if (/\b(?:https?:\/\/|www\.|javascript:|data:|file:|ftp:)/i.test(proof.project_title)) {
    return {
      error: "Project title must not contain URLs or web links. Please provide a concise title and place repository or portfolio links in the designated Project URL field.",
      success: false,
    };
  }

  if (!proof.project_description?.trim() || proof.project_description.trim().length < 10) {
    return {
      error: "Please provide a project description detailing your technical implementation (at least 10 characters).",
      success: false,
    };
  }

  // Reject new project descriptions containing URLs outside the designated project URL field
  const descUrlMatches = proof.project_description.match(
    /\b(?:https?:\/\/|www\.|javascript:|data:|file:|ftp:)[^\s<>"'{}|\\^`\[\]]+/gi
  );
  if (descUrlMatches && descUrlMatches.length > 0) {
    const designatedUrl = proof.project_url?.trim().toLowerCase() || "";
    for (const rawUrl of descUrlMatches) {
      const cleanUrl = rawUrl.replace(/[.,;:!?)]+$/, "");
      const normalizedUrl = cleanUrl.toLowerCase().startsWith("www.") ? `https://${cleanUrl.toLowerCase()}` : cleanUrl.toLowerCase();
      if (!sanitizeEvidenceUrl(normalizedUrl) || (designatedUrl && normalizedUrl !== designatedUrl && !normalizedUrl.startsWith(designatedUrl))) {
        return {
          error: "Project description must not contain external URLs outside the designated Project URL field. Please describe your technical implementation here and place links exclusively in the Project URL field.",
          success: false,
        };
      }
    }
  }

  if (!proof.project_url?.trim()) {
    return { error: "Please provide a valid public project URL or repository link.", success: false };
  }

  // Validate project evidence URL: must be valid HTTPS and pass allowlist, rejecting unsafe schemes, localhost & private IPs
  const sanitizedProjectUrl = sanitizeEvidenceUrl(proof.project_url);
  if (!sanitizedProjectUrl) {
    return {
      error: "Please provide a valid, secure public project URL or repository link (HTTPS only). Dangerous schemes, localhost, and private network addresses are strictly prohibited.",
      success: false,
    };
  }

  const { data: attempt, error: attemptError } = await supabase
    .from("assessment_attempts")
    .select(`
      id,
      user_id,
      skill_id,
      assessment_id,
      status,
      score,
      evaluation,
      skill:skills(id, name, category, status, user_id)
    `)
    .eq("id", attemptId)
    .eq("user_id", user.id)
    .single();

  if (attemptError || !attempt) {
    return { error: "Assessment attempt not found or access denied.", success: false };
  }

  const skill = attempt.skill as unknown as (SkillRow & { user_id?: string });
  if (skill.user_id && skill.user_id !== user.id) {
    return { error: "Unauthorized access to skill.", success: false };
  }

  if (attempt.status !== "passed") {
    return { error: "Project proof can only be submitted for attempts that passed the MCQ benchmark.", success: false };
  }

  const existingEval = (attempt.evaluation as AssessmentEvaluation) || {};

  if (existingEval.verification_decision === "rejected") {
    return {
      error: "This project proof submission was already evaluated and rejected. Please attempt a new assessment challenge to retry verification.",
      success: false,
    };
  }

  if (existingEval.verification_decision === "verified") {
    return {
      error: "This skill has already been verified.",
      success: false,
    };
  }

  const provider = getAssessmentProvider();

  // AI Evaluation of Project Proof
  const aiResult = await provider.evaluateProjectProof({
    skillName: skill.name,
    category: skill.category,
    projectTitle: proof.project_title.trim(),
    projectDescription: proof.project_description.trim(),
    projectUrl: proof.project_url.trim(),
    evidenceType: proof.evidence_type,
  });

  const mcqScore = existingEval.score || attempt.score || 0;
  const projectScore = aiResult.overall_project_score;

  // Weighted Final Verification Score: 60% MCQ + 40% Project Proof
  const finalVerificationScore = Math.round(mcqScore * 0.6 + projectScore * 0.4);

  // Verification Decision Rules
  const isFinalVerified =
    aiResult.verified && finalVerificationScore >= 75 && aiResult.skill_relevance_score >= 60;

  const updatedEvaluation: AssessmentEvaluation = {
    ...existingEval,
    project_proof: {
      ...proof,
      submitted_at: new Date().toISOString(),
    },
    project_verification: aiResult,
    final_verification_score: finalVerificationScore,
    verification_decision: isFinalVerified ? "verified" : "rejected",
    reasoning: isFinalVerified
      ? `Skill '${skill.name}' verified with a final score of ${finalVerificationScore}% (MCQ: ${mcqScore}%, Project Proof: ${projectScore}%).`
      : `Project proof verification rejected for '${skill.name}': ${aiResult.reasoning}`,
  };

  const completedTime = new Date().toISOString();

  // Update Attempt record with final evaluation & combined score
  const { error: attemptUpdateError } = await supabase
    .from("assessment_attempts")
    .update({
      evaluation: updatedEvaluation,
      score: finalVerificationScore,
      updated_at: completedTime,
    })
    .eq("id", attempt.id)
    .eq("user_id", user.id);

  if (attemptUpdateError) {
    console.error("[submitProjectProof] Failed to update assessment attempt:", attemptUpdateError);
    return {
      error: `Failed to save project proof evaluation: ${attemptUpdateError.message}`,
      success: false,
    };
  }

  // Requirement 9: Record project proof submission and evaluation audit events
  await recordVerificationAuditEvent({
    userId: user.id,
    skillId: skill.id,
    assessmentAttemptId: attempt.id,
    eventType: "project_proof_submitted",
    metadataSafe: {
      evidence_type: proof.evidence_type,
      project_title: proof.project_title,
    },
    client: supabase,
  });

  await recordVerificationAuditEvent({
    userId: user.id,
    skillId: skill.id,
    assessmentAttemptId: attempt.id,
    eventType: "project_evaluated",
    metadataSafe: {
      project_score: projectScore,
      verified: aiResult.verified,
      final_score: finalVerificationScore,
    },
    client: supabase,
  });

  // Update Skill status based on decision
  if (isFinalVerified) {
    const { error: skillUpdateError } = await supabase
      .from("skills")
      .update({
        status: "verified",
        score: finalVerificationScore,
        updated_at: completedTime,
      })
      .eq("id", skill.id)
      .eq("user_id", user.id);

    if (skillUpdateError) {
      console.error("[submitProjectProof] Failed to update skill status:", skillUpdateError);
      return {
        error: `Failed to update skill status to verified: ${skillUpdateError.message}`,
        success: false,
      };
    }

    // Requirement 9: Record skill_verified audit event
    await recordVerificationAuditEvent({
      userId: user.id,
      skillId: skill.id,
      assessmentAttemptId: attempt.id,
      eventType: "skill_verified",
      metadataSafe: {
        final_score: finalVerificationScore,
      },
      client: supabase,
    });

    // Automatically issue verified certificate immediately after skill verification
    const certResult = await issueCertificate(attempt.id);
    if (!certResult.success) {
      console.error("[submitProjectProof] Skill verified but certificate issuance failed:", certResult.error);
      revalidatePath("/dashboard/skills");
      revalidatePath("/dashboard/assessments");
      revalidatePath("/dashboard/certificates");
      revalidatePath("/dashboard");

      return {
        error: `Skill verified successfully, but certificate issuance failed: ${certResult.error}`,
        success: false,
        data: updatedEvaluation,
      };
    }
  } else {
    const { count } = await supabase
      .from("skill_evidence")
      .select("id", { count: "exact", head: true })
      .eq("skill_id", skill.id)
      .eq("user_id", user.id);

    const targetStatus = count && count > 0 ? "supported" : "unverified";

    const { error: skillUpdateError } = await supabase
      .from("skills")
      .update({
        status: targetStatus,
        score: finalVerificationScore,
        updated_at: completedTime,
      })
      .eq("id", skill.id)
      .eq("user_id", user.id);

    if (skillUpdateError) {
      console.error("[submitProjectProof] Failed to update skill status:", skillUpdateError);
      return {
        error: `Failed to update skill status: ${skillUpdateError.message}`,
        success: false,
      };
    }
  }

  revalidatePath("/dashboard/skills");
  revalidatePath("/dashboard/assessments");
  revalidatePath("/dashboard/certificates");
  revalidatePath("/dashboard");

  return { error: null, success: true, data: updatedEvaluation };
}

/**
 * Retrieves the comprehensive result summary for a completed attempt.
 */
export async function getAssessmentResult(attemptId: string): Promise<
  ActionResult<{
    attempt: SanitizedAssessmentAttempt;
    evaluation: AssessmentEvaluation;
    explanations: Record<string, string>;
  }>
> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated.", success: false };
  }

  const { data: attempt, error: attemptError } = await supabase
    .from("assessment_attempts")
    .select(`
      *,
      skill:skills(name, category)
    `)
    .eq("id", attemptId)
    .eq("user_id", user.id)
    .single();

  if (attemptError || !attempt) {
    return { error: "Attempt not found.", success: false };
  }

  const skillInfo = (attempt.skill as unknown as { name: string; category: string } | null) || {
    name: "Skill",
    category: "Technical",
  };

  // Use stored evaluation if it contains a valid numeric score;
  // fall back to reconstructing from top-level columns when evaluation is empty ({}) or missing score.
  const rawEval = attempt.evaluation as AssessmentEvaluation | null | undefined;
  const hasValidEval = rawEval != null && typeof (rawEval as unknown as Record<string, unknown>).score === "number";
  const storedCompetencyScores = (attempt.competency_scores as Record<string, number>) || {};
  const storedQuestions = (attempt.generated_questions as unknown[]) || [];
  const evaluation: AssessmentEvaluation = hasValidEval
    ? rawEval!
    : {
        score: typeof attempt.score === "number" ? attempt.score : 0,
        competency_scores: storedCompetencyScores,
        passed: attempt.status === "passed",
        confidence: 1.0,
        critical_passed: attempt.status === "passed",
        correct_count: 0,
        total_questions: storedQuestions.length,
        verification_decision: attempt.status === "passed" ? "pending_project" : "failed_mcq",
        reasoning: "",
      };

  const sanitized: SanitizedAssessmentAttempt = {
    id: attempt.id,
    skillId: attempt.skill_id,
    skillName: skillInfo.name,
    category: skillInfo.category,
    assessmentId: attempt.assessment_id,
    status: attempt.status as SanitizedAssessmentAttempt["status"],
    score: attempt.score,
    competency_scores: (attempt.competency_scores as Record<string, number>) || {},
    questions: (attempt.generated_questions as AssessmentQuestion[]) || [],
    submitted_answers: (attempt.submitted_answers as Record<string, string>) || {},
    started_at: attempt.started_at,
    expires_at: attempt.expires_at,
    duration_minutes: 25,
    remaining_seconds: 0,
    seed: attempt.seed,
    evaluation,
  };
  // Extract explanations from grading_manifest now that assessment is completed
  const manifest = (attempt.grading_manifest as Record<string, QuestionGradingKey>) || {};
  const explanations: Record<string, string> = {};
  for (const [qId, val] of Object.entries(manifest)) {
    if (val?.explanation) {
      explanations[qId] = val.explanation;
    }
  }

  return {
    error: null,
    success: true,
    data: {
      attempt: sanitized,
      evaluation,
      explanations,
    },
  };
}
