"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import {
  SkillEvidenceLink,
  SkillEvidenceRow,
  SkillRow,
  UserSkillWithEvidence,
  ProviderEvidenceRow,
  SkillVerificationStatus,
} from "@/types/database";
import { evaluateEvidenceMatch } from "@/lib/skills/evidence-matcher";

// Internal fallback catalog used when the database skill_catalog table is empty
const FALLBACK_CATALOG = [
  { id: "fallback-1", name: "AntiGravity", slug: "antigravity", description: "Advanced Agentic AI Assistant", category: "AI Tools & Productivity", icon_name: "bot", is_active: true },
  { id: "fallback-2", name: "GitHub Desktop", slug: "github-desktop", description: "GUI for managing Git repositories", category: "Git & GitHub", icon_name: "github", is_active: true },
  { id: "fallback-3", name: "Vercel", slug: "vercel", description: "Deployment and hosting for frontend applications", category: "Cloud & Infrastructure", icon_name: "cloud", is_active: true },
  { id: "fallback-4", name: "Windsurf", slug: "windsurf", description: "AI-powered IDE and coding assistant", category: "AI-Assisted Coding", icon_name: "code", is_active: true },
  { id: "fallback-5", name: "Social Coach", slug: "social-coach", description: "AI assistant for social media", category: "AI Tools & Productivity", icon_name: "message-square", is_active: true },
  { id: "fallback-6", name: "Graphic Design", slug: "graphic-design", description: "Visual content creation using GIMP, Inkscape, Adobe Products", category: "Design/Creative", icon_name: "pen-tool", is_active: true },
  { id: "fallback-7", name: "Video Editing", slug: "video-editing", description: "Editing and producing video content", category: "Design/Creative", icon_name: "video", is_active: true },
  { id: "fallback-8", name: "Reddit Posting", slug: "reddit-posting", description: "Community engagement and marketing on Reddit", category: "Social Media Management", icon_name: "message-circle", is_active: true },
  { id: "fallback-9", name: "Recruiting", slug: "recruiting", description: "Talent acquisition and sourcing", category: "Professional", icon_name: "users", is_active: true },
  { id: "fallback-10", name: "Google Sheets", slug: "google-sheets", description: "Spreadsheet creation and data analysis", category: "Productivity", icon_name: "table", is_active: true },
  { id: "fallback-11", name: "Google Docs", slug: "google-docs", description: "Document creation and collaboration", category: "Productivity", icon_name: "file-text", is_active: true },
  { id: "fallback-12", name: "Google Slides", slug: "google-slides", description: "Presentation creation and design", category: "Productivity", icon_name: "presentation", is_active: true },
  { id: "fallback-13", name: "Google Sheets Scripting with AI Tools", slug: "google-sheets-ai-scripting", description: "Automating Sheets with Apps Script and AI", category: "Automation", icon_name: "code", is_active: true },
  { id: "fallback-14", name: "Prompt Engineering", slug: "prompt-engineering", description: "Designing effective prompts for AI models", category: "AI Tools & Productivity", icon_name: "terminal", is_active: true },
  { id: "fallback-15", name: "Frontend Development", slug: "frontend-development", description: "Building user interfaces for the web", category: "Web Development", icon_name: "layout", is_active: true },
  { id: "fallback-16", name: "Backend Development", slug: "backend-development", description: "Building server-side logic and APIs", category: "Web Development", icon_name: "server", is_active: true },
  { id: "fallback-17", name: "Full-Stack Development", slug: "full-stack-development", description: "End-to-end web application development", category: "Web Development", icon_name: "layers", is_active: true },
  { id: "fallback-18", name: "React", slug: "react", description: "JavaScript library for building user interfaces", category: "Frontend Development", icon_name: "code", is_active: true },
  { id: "fallback-19", name: "Next.js", slug: "nextjs", description: "React framework for production", category: "Frontend Development", icon_name: "triangle", is_active: true },
  { id: "fallback-20", name: "TypeScript", slug: "typescript", description: "Typed superset of JavaScript", category: "Programming Languages", icon_name: "file-code", is_active: true },
  { id: "fallback-21", name: "Python", slug: "python", description: "General-purpose programming language", category: "Programming Languages", icon_name: "terminal", is_active: true },
  { id: "fallback-22", name: "UI/UX Design", slug: "ui-ux-design", description: "User interface and experience design", category: "Design/Creative", icon_name: "layout-template", is_active: true },
  { id: "fallback-23", name: "Figma", slug: "figma", description: "Collaborative interface design tool", category: "Design/Creative", icon_name: "figma", is_active: true },
  { id: "fallback-24", name: "Digital Marketing", slug: "digital-marketing", description: "Online marketing and advertising", category: "Professional", icon_name: "trending-up", is_active: true },
  { id: "fallback-25", name: "SEO", slug: "seo", description: "Search Engine Optimization", category: "Professional", icon_name: "search", is_active: true },
  { id: "fallback-26", name: "Data Analysis", slug: "data-analysis", description: "Extracting insights from data", category: "Professional", icon_name: "bar-chart", is_active: true },
];

/**
 * Fetches the global skill catalog with fallback safety
 */
export async function getSkillCatalog() {
  const supabase = createServerSupabaseClient();
  
  try {
    const { data, error } = await supabase
      .from("skill_catalog")
      .select("*")
      .eq("is_active", true)
      .order("category", { ascending: true })
      .order("name", { ascending: true });

    if (error || !data || data.length === 0) {
      return FALLBACK_CATALOG;
    }

    return data;
  } catch (err) {
    console.warn("[getSkillCatalog] Error querying database, using fallback catalog:", err);
    return FALLBACK_CATALOG;
  }
}

/**
 * Retrieves all declared user skills enriched with real linked evidence counts
 * and calculated verification state (unverified, supported, pending, verified).
 */
export async function getUserSkills(userId: string): Promise<UserSkillWithEvidence[]> {
  const supabase = createServerSupabaseClient();
  
  try {
    // 1. Fetch user skills
    const { data: skills, error: skillsError } = await supabase
      .from("skills")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (skillsError || !skills) {
      console.error("[getUserSkills] Error fetching skills:", skillsError);
      return [];
    }

    if (skills.length === 0) {
      return [];
    }

    const skillIds = skills.map((s: SkillRow) => s.id);

    // 2. Fetch all linked skill_evidence for these skills
    const { data: links, error: linksError } = await supabase
      .from("skill_evidence")
      .select(`
        id,
        skill_id,
        evidence_id,
        link_type,
        relevance_score,
        confidence,
        metadata,
        created_at,
        evidence:provider_evidence (*)
      `)
      .in("skill_id", skillIds)
      .eq("user_id", userId);

    if (linksError) {
      console.warn("[getUserSkills] Warning fetching skill_evidence:", linksError.message);
    }

    // Group links by skill_id
    const linksBySkillId: Record<string, SkillEvidenceLink[]> = {};
    if (links) {
      for (const link of links) {
        if (!linksBySkillId[link.skill_id]) {
          linksBySkillId[link.skill_id] = [];
        }
        linksBySkillId[link.skill_id].push({
          id: link.id,
          skillId: link.skill_id,
          evidenceId: link.evidence_id,
          linkType: link.link_type as "auto" | "manual",
          relevanceScore: link.relevance_score,
          confidence: link.confidence as "high" | "medium" | "low",
          metadata: (link.metadata as Record<string, unknown>) || {},
          createdAt: link.created_at,
          evidence: link.evidence as unknown as ProviderEvidenceRow,
        });
      }
    }

    // 3. Enrich skill objects with verified status & count
    return skills.map((skill: SkillRow) => {
      const skillLinks = linksBySkillId[skill.id] || [];
      const evidenceCount = skillLinks.length;

      // Determine effective verification status
      let calculatedStatus: SkillVerificationStatus = skill.status as SkillVerificationStatus;

      if (skill.status === "verified") {
        calculatedStatus = "verified";
      } else if (skill.status === "pending") {
        calculatedStatus = "pending";
      } else if (evidenceCount > 0) {
        calculatedStatus = "supported";
      } else {
        calculatedStatus = "unverified";
      }

      return {
        ...skill,
        status: calculatedStatus,
        evidenceCount,
        evidenceLinks: skillLinks,
        assessmentStatus: calculatedStatus === "verified" ? "passed" : calculatedStatus === "pending" ? "pending" : "none",
      };
    });
  } catch (err) {
    console.error("[getUserSkills] Unexpected exception:", err);
    return [];
  }
}

/**
 * Automatically discovers and links relevant provider evidence to user skills
 * using deterministic hierarchy matching.
 */
export async function autoLinkEvidenceForUser(targetUserId?: string): Promise<{ linkedCount: number; error: string | null }> {
  const supabase = createServerSupabaseClient();
  
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  const userId = targetUserId || user?.id;

  if (!userId || (user && targetUserId && user.id !== targetUserId)) {
    return { linkedCount: 0, error: "Unauthorized user." };
  }

  try {
    // 1. Fetch user skills and provider evidence in parallel
    const [skillsRes, evidenceRes] = await Promise.all([
      supabase.from("skills").select("*").eq("user_id", userId),
      supabase.from("provider_evidence").select("*").eq("user_id", userId),
    ]);

    const skills = skillsRes.data || [];
    const evidenceItems = evidenceRes.data || [];

    if (skills.length === 0 || evidenceItems.length === 0) {
      return { linkedCount: 0, error: null };
    }

    let linksCreated = 0;
    const skillsToUpdateSupported: string[] = [];

    // 2. Evaluate all pairs against deterministic rules
    for (const skill of skills) {
      let skillHasMatch = false;

      for (const evidence of evidenceItems) {
        const evalResult = evaluateEvidenceMatch(skill, evidence as ProviderEvidenceRow);

        if (evalResult.matched) {
          skillHasMatch = true;

          const metadata = {
            confidence: evalResult.confidence,
            score: evalResult.score,
            reasons: evalResult.reasons,
            matched_fields: evalResult.matched_fields,
            linked_at: new Date().toISOString(),
          };

          const { error: linkError } = await supabase
            .from("skill_evidence")
            .upsert(
              {
                user_id: userId,
                skill_id: skill.id,
                evidence_id: evidence.id,
                link_type: "auto",
                relevance_score: evalResult.score,
                confidence: evalResult.confidence,
                metadata,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "skill_id,evidence_id" }
            );

          if (!linkError) {
            linksCreated++;
          }
        }
      }

      if (skillHasMatch && skill.status === "unverified") {
        skillsToUpdateSupported.push(skill.id);
      }
    }

    // 3. Elevate unverified skills with evidence to 'supported'
    if (skillsToUpdateSupported.length > 0) {
      await supabase
        .from("skills")
        .update({ status: "supported", updated_at: new Date().toISOString() })
        .in("id", skillsToUpdateSupported)
        .eq("user_id", userId);
    }

    revalidatePath("/dashboard/skills");
    revalidatePath("/dashboard/evidence");
    revalidatePath("/dashboard");

    return { linkedCount: linksCreated, error: null };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Auto-linking error";
    console.error("[autoLinkEvidenceForUser] Exception:", err);
    return { linkedCount: 0, error: msg };
  }
}

/**
 * Adds a new declared skill to the user's matrix and immediately triggers
 * auto-linking against existing provider evidence.
 */
export async function addUserSkill(skillData: {
  name: string;
  category: string;
  level?: string;
}) {
  const supabase = createServerSupabaseClient();
  
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  
  if (userError || !user) {
    return { error: "Not authenticated" };
  }

  // Check if skill is already declared
  const { data: existing } = await supabase
    .from("skills")
    .select("id")
    .eq("user_id", user.id)
    .ilike("name", skillData.name.trim())
    .maybeSingle();

  if (existing) {
    return { error: `Skill "${skillData.name}" is already in your skills matrix.` };
  }

  // 1. Insert skill as unverified
  const { data: newSkill, error } = await supabase
    .from("skills")
    .insert({
      user_id: user.id,
      name: skillData.name.trim(),
      category: skillData.category,
      level: skillData.level || "Intermediate",
      status: "unverified",
    })
    .select()
    .single();

  if (error || !newSkill) {
    console.error("[addUserSkill] Error adding skill:", error);
    return { error: error?.message || "Failed to add skill." };
  }

  // 2. Immediately scan existing evidence for this skill
  const { data: userEvidence } = await supabase
    .from("provider_evidence")
    .select("*")
    .eq("user_id", user.id);

  let hasLinkedEvidence = false;

  if (userEvidence && userEvidence.length > 0) {
    for (const evidence of userEvidence) {
      const match = evaluateEvidenceMatch(newSkill, evidence as ProviderEvidenceRow);
      if (match.matched) {
        hasLinkedEvidence = true;
        await supabase
          .from("skill_evidence")
          .upsert(
            {
              user_id: user.id,
              skill_id: newSkill.id,
              evidence_id: evidence.id,
              link_type: "auto",
              relevance_score: match.score,
              confidence: match.confidence,
              metadata: {
                confidence: match.confidence,
                score: match.score,
                reasons: match.reasons,
                matched_fields: match.matched_fields,
                linked_at: new Date().toISOString(),
              },
            },
            { onConflict: "skill_id,evidence_id" }
          );
      }
    }

    if (hasLinkedEvidence) {
      await supabase
        .from("skills")
        .update({ status: "supported", updated_at: new Date().toISOString() })
        .eq("id", newSkill.id)
        .eq("user_id", user.id);
    }
  }

  revalidatePath("/dashboard/skills");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard");

  return { success: true, data: newSkill };
}

/**
 * Removes a declared skill and automatically cascades delete to skill_evidence links.
 */
export async function deleteUserSkill(skillId: string) {
  const supabase = createServerSupabaseClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated" };
  }

  const { error } = await supabase
    .from("skills")
    .delete()
    .eq("id", skillId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard/skills");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard");

  return { success: true };
}

/**
 * Manually links an evidence item to a declared skill.
 * Strictly verifies that both the skill and the evidence item belong to the authenticated user.
 */
export async function linkEvidenceToSkill(
  skillId: string,
  evidenceId: string,
  customNotes?: string
) {
  const supabase = createServerSupabaseClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated" };
  }

  // 1. Verify ownership of Skill
  const { data: skill, error: skillError } = await supabase
    .from("skills")
    .select("id, name, status")
    .eq("id", skillId)
    .eq("user_id", user.id)
    .single();

  if (skillError || !skill) {
    return { error: "Skill not found or access denied." };
  }

  // 2. Verify ownership of Evidence item
  const { data: evidence, error: evError } = await supabase
    .from("provider_evidence")
    .select("id, title")
    .eq("id", evidenceId)
    .eq("user_id", user.id)
    .single();

  if (evError || !evidence) {
    return { error: "Evidence item not found or access denied." };
  }

  // 3. Upsert relationship
  const metadata = {
    confidence: "high",
    score: 100,
    reasons: [`Manually linked by user as proof for '${skill.name}'`],
    notes: customNotes || null,
    linked_at: new Date().toISOString(),
  };

  const { error: insertError } = await supabase
    .from("skill_evidence")
    .upsert(
      {
        user_id: user.id,
        skill_id: skill.id,
        evidence_id: evidence.id,
        link_type: "manual",
        relevance_score: 100,
        confidence: "high",
        metadata,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "skill_id,evidence_id" }
    );

  if (insertError) {
    return { error: insertError.message };
  }

  // 4. Update status to supported if was unverified
  if (skill.status === "unverified") {
    await supabase
      .from("skills")
      .update({ status: "supported", updated_at: new Date().toISOString() })
      .eq("id", skill.id)
      .eq("user_id", user.id);
  }

  revalidatePath("/dashboard/skills");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard");

  return { success: true };
}

/**
 * Unlinks an evidence item from a skill.
 * Reverts skill status to 'unverified' if 0 evidence items remain.
 */
export async function unlinkEvidenceFromSkill(skillId: string, evidenceId: string) {
  const supabase = createServerSupabaseClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated" };
  }

  // 1. Delete link
  const { error: deleteError } = await supabase
    .from("skill_evidence")
    .delete()
    .eq("skill_id", skillId)
    .eq("evidence_id", evidenceId)
    .eq("user_id", user.id);

  if (deleteError) {
    return { error: deleteError.message };
  }

  // 2. Check remaining evidence count for this skill
  const { count } = await supabase
    .from("skill_evidence")
    .select("id", { count: "exact", head: true })
    .eq("skill_id", skillId)
    .eq("user_id", user.id);

  // If 0 evidence remains and skill was supported, revert to unverified
  if ((count === 0 || count === null)) {
    const { data: skill } = await supabase
      .from("skills")
      .select("status")
      .eq("id", skillId)
      .eq("user_id", user.id)
      .single();

    if (skill && skill.status === "supported") {
      await supabase
        .from("skills")
        .update({ status: "unverified", updated_at: new Date().toISOString() })
        .eq("id", skillId)
        .eq("user_id", user.id);
    }
  }

  revalidatePath("/dashboard/skills");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard");

  return { success: true };
}

/**
 * Retrieves detailed evidence items and links for a specific skill.
 */
export async function getSkillEvidenceDetails(skillId: string): Promise<{
  skill: UserSkillWithEvidence | null;
  links: SkillEvidenceLink[];
  allUserEvidence: ProviderEvidenceRow[];
  error: string | null;
}> {
  const supabase = createServerSupabaseClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return { skill: null, links: [], allUserEvidence: [], error: "Not authenticated" };
  }

  try {
    const [skillRes, linksRes, allEvRes] = await Promise.all([
      supabase.from("skills").select("*").eq("id", skillId).eq("user_id", user.id).single(),
      supabase
        .from("skill_evidence")
        .select(`
          id,
          skill_id,
          evidence_id,
          link_type,
          relevance_score,
          confidence,
          metadata,
          created_at,
          evidence:provider_evidence (*)
        `)
        .eq("skill_id", skillId)
        .eq("user_id", user.id),
      supabase.from("provider_evidence").select("*").eq("user_id", user.id).order("stars_count", { ascending: false }),
    ]);

    if (skillRes.error || !skillRes.data) {
      return { skill: null, links: [], allUserEvidence: [], error: "Skill not found" };
    }

    const links: SkillEvidenceLink[] = (linksRes.data || []).map((l: SkillEvidenceRow & { evidence: unknown }) => ({
      id: l.id,
      skillId: l.skill_id,
      evidenceId: l.evidence_id,
      linkType: l.link_type as "auto" | "manual",
      relevanceScore: l.relevance_score,
      confidence: l.confidence as "high" | "medium" | "low",
      metadata: (l.metadata as Record<string, unknown>) || {},
      createdAt: l.created_at,
      evidence: l.evidence as unknown as ProviderEvidenceRow,
    }));

    const skillObj: UserSkillWithEvidence = {
      ...skillRes.data,
      status: skillRes.data.status as SkillVerificationStatus,
      evidenceCount: links.length,
      evidenceLinks: links,
    };

    return {
      skill: skillObj,
      links,
      allUserEvidence: (allEvRes.data as ProviderEvidenceRow[]) || [],
      error: null,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error fetching details";
    return { skill: null, links: [], allUserEvidence: [], error: msg };
  }
}
