/**
 * Evidence Relevance Matching Utilities
 *
 * Pure, synchronous functions for evaluating how well a piece of provider
 * evidence supports a declared skill. Kept in a separate (non-server-action)
 * module so they can be used both from server actions and from any shared logic
 * without violating the Next.js "use server" constraint that all exports must be
 * async functions.
 */

import { ProviderEvidenceRow } from "@/types/database";

/**
 * Normalizes skill and technology strings for deterministic matching
 */
export function normalizeIdentifier(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Common technology alias dictionary for high/medium precision matching
 */
export const TECH_ALIASES: Record<string, string[]> = {
  typescript: ["typescript", "ts"],
  javascript: ["javascript", "js", "node", "nodejs"],
  react: ["react", "reactjs", "react-dom"],
  nextjs: ["nextjs", "next.js", "next"],
  python: ["python", "python3", "py", "django", "fastapi", "flask"],
  figma: ["figma"],
  uiuxdesign: ["ui", "ux", "ui-ux", "ui/ux", "user-interface", "design", "wireframe", "prototype"],
  graphicdesign: ["graphic-design", "graphics", "illustration", "branding", "photoshop", "illustrator"],
  frontenddevelopment: ["frontend", "front-end", "web", "html", "css", "tailwindcss", "react", "nextjs", "vue", "svelte"],
  backenddevelopment: ["backend", "back-end", "api", "rest-api", "graphql", "node", "express", "postgres", "sql", "server"],
  fullstackdevelopment: ["fullstack", "full-stack", "web-development"],
  vercel: ["vercel", "deployment", "serverless", "edge"],
  antigravity: ["antigravity", "agent", "ai-assistant"],
  promptengineering: ["prompt-engineering", "prompt", "llm", "genai", "gpt"],
  dataanalysis: ["data-analysis", "pandas", "numpy", "jupyter", "sql", "analytics"],
};

export interface MatchEvaluation {
  matched: boolean;
  confidence: "high" | "medium" | "low";
  score: number;
  reasons: string[];
  matched_fields: string[];
}

/**
 * Deterministic Evidence Relevance Hierarchy Evaluation
 *
 * HIGH (Score: 90 - 100):
 * - Primary language exact match
 * - Language byte breakdown presence
 * - Explicit provider framework / software metadata
 *
 * MEDIUM (Score: 65 - 80):
 * - Repository topics / provider tags match
 * - Dribbble shot tags match
 * - Behance project gallery category alignment
 *
 * LOW (Score: 20 - 45):
 * - Substring in title or description text
 * - Excluded from auto-linking (Score < 60)
 */
export function evaluateEvidenceMatch(
  skill: { name: string; category?: string },
  evidence: ProviderEvidenceRow
): MatchEvaluation {
  const normSkillName = normalizeIdentifier(skill.name);
  const aliases = TECH_ALIASES[normSkillName] || [normSkillName];

  const reasons: string[] = [];
  const matched_fields: string[] = [];
  let maxScore = 0;
  let confidence: "high" | "medium" | "low" = "low";

  // 1. HIGH TIER: Primary Language Match (Score: 100)
  if (evidence.primary_language) {
    const normPrimary = normalizeIdentifier(evidence.primary_language);
    if (normPrimary === normSkillName || aliases.includes(normPrimary)) {
      maxScore = Math.max(maxScore, 100);
      confidence = "high";
      reasons.push(`Primary repository language '${evidence.primary_language}' directly matches skill '${skill.name}'`);
      matched_fields.push("primary_language");
    }
  }

  // 2. HIGH TIER: Language Breakdown JSON (Score: 90)
  if (evidence.languages && typeof evidence.languages === "object") {
    const langMap = evidence.languages as Record<string, unknown>;
    for (const langKey of Object.keys(langMap)) {
      const normLangKey = normalizeIdentifier(langKey);
      if (normLangKey === normSkillName || aliases.includes(normLangKey)) {
        if (maxScore < 90) {
          maxScore = 90;
          confidence = "high";
        }
        reasons.push(`Repository codebase contains verified '${langKey}' files`);
        matched_fields.push("languages");
        break;
      }
    }
  }

  // 3. HIGH TIER: Explicit Provider Metadata (Score: 95)
  if (evidence.provider === "vercel" && (normSkillName === "vercel" || normSkillName === "frontenddevelopment" || normSkillName === "nextjs" || normSkillName === "react")) {
    maxScore = Math.max(maxScore, 95);
    confidence = "high";
    reasons.push(`Verified live Vercel production deployment supports '${skill.name}'`);
    matched_fields.push("provider_metadata");
  }

  // 4. MEDIUM TIER: Topics / Tags (Score: 75)
  if (evidence.topics && Array.isArray(evidence.topics) && evidence.topics.length > 0) {
    for (const topic of evidence.topics) {
      const normTopic = normalizeIdentifier(topic);
      if (normTopic === normSkillName || aliases.includes(normTopic)) {
        if (maxScore < 75) {
          maxScore = 75;
          confidence = "medium";
        }
        reasons.push(`Repository topic tag '${topic}' matches skill '${skill.name}'`);
        matched_fields.push("topics");
        break;
      }
    }
  }

  // 5. MEDIUM TIER: Design Provider Signals (Score: 70)
  if ((evidence.provider === "dribbble" || evidence.provider === "behance") &&
      (skill.category === "Design/Creative" || normSkillName.includes("design") || normSkillName.includes("figma") || normSkillName.includes("uiux"))) {
    if (maxScore < 70) {
      maxScore = 70;
      confidence = "medium";
    }
    reasons.push(`Verified ${evidence.provider === "dribbble" ? "Dribbble shot" : "Behance portfolio"} supports creative design skill '${skill.name}'`);
    matched_fields.push("provider_category");
  }

  // 6. LOW TIER: Substring in Title or Description (Score: 30-40) - Not auto-linked
  if (maxScore === 0) {
    const titleMatch = aliases.some(a => normalizeIdentifier(evidence.title).includes(a));
    const descMatch = evidence.description && aliases.some(a => normalizeIdentifier(evidence.description!).includes(a));

    if (titleMatch) {
      maxScore = 40;
      confidence = "low";
      reasons.push(`Repository title '${evidence.title}' mentions keyword`);
      matched_fields.push("title");
    } else if (descMatch) {
      maxScore = 30;
      confidence = "low";
      reasons.push(`Project description mentions keyword`);
      matched_fields.push("description");
    }
  }

  // Auto-linking requires deterministic score >= 60 (MEDIUM or HIGH)
  const isAutoLinkEligible = maxScore >= 60;

  return {
    matched: isAutoLinkEligible,
    confidence,
    score: maxScore,
    reasons,
    matched_fields,
  };
}
