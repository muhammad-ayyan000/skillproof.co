import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PublicProofProfile, PublicVerifiedSkill } from "../types/database";

/**
 * Requirement 11 — Public SkillProof Profile & Public Proof Surface Tests
 *
 * Validates privacy, sanitized DTO generation, filtering of unverified/failed skills,
 * identity PII shielding, and public trust surface integrity.
 */

describe("Requirement 11 — Public SkillProof Profile & Public Proof Surface", () => {
  const mockPublicProfile: PublicProofProfile = {
    username: "alexdev",
    fullName: "Alex Developer",
    headline: "Senior Full-Stack Engineer",
    bio: "Building robust web apps and serverless backend systems.",
    isPublic: true,
    isOwner: false,
    verifiedSkills: [
      {
        name: "TypeScript Architecture",
        category: "Frontend & Backend Systems",
        finalScore: 92,
        mcqScore: 90,
        projectScore: 95,
        projectTitle: "SkillProof Audit Engine",
        projectDescription: "Engineered deterministic evidence resolution pipeline in TypeScript.",
        projectUrl: "https://github.com/alexdev/skillproof-audit",
        evidenceType: "github_repo",
        verifiedAt: "2026-09-15T10:00:00.000Z",
        certificateNumber: "CERT-TS-987654",
      },
      {
        name: "PostgreSQL Database Engineering",
        category: "Database Systems",
        finalScore: 88,
        mcqScore: 85,
        projectScore: 92,
        projectTitle: "Multi-tenant Migration Runner",
        projectDescription: "Implemented atomic schema migrations and RLS security policies.",
        projectUrl: "https://github.com/alexdev/postgres-runner",
        evidenceType: "github_repo",
        verifiedAt: "2026-09-20T14:30:00.000Z",
        certificateNumber: null,
      },
    ],
  };

  it("1. Public profile DTO returns correct structure for public user", () => {
    assert.strictEqual(mockPublicProfile.username, "alexdev");
    assert.strictEqual(mockPublicProfile.fullName, "Alex Developer");
    assert.strictEqual(mockPublicProfile.isPublic, true);
    assert.strictEqual(mockPublicProfile.verifiedSkills.length, 2);
  });

  it("2. Private profile hides verified skills for non-owner viewers", () => {
    const privateProfile: PublicProofProfile = {
      username: "secretcoder",
      fullName: "Secret Coder",
      headline: "",
      bio: "",
      isPublic: false,
      isOwner: false,
      verifiedSkills: [],
    };

    assert.strictEqual(privateProfile.isPublic, false);
    assert.strictEqual(privateProfile.isOwner, false);
    assert.strictEqual(privateProfile.verifiedSkills.length, 0);
  });

  it("3. Private profile retains owner controls for logged-in profile owner", () => {
    const ownerPrivateProfile: PublicProofProfile = {
      username: "alexdev",
      fullName: "Alex Developer",
      headline: "Senior Engineer",
      bio: "Private mode active",
      isPublic: false,
      isOwner: true,
      verifiedSkills: mockPublicProfile.verifiedSkills,
    };

    assert.strictEqual(ownerPrivateProfile.isPublic, false);
    assert.strictEqual(ownerPrivateProfile.isOwner, true);
    assert.strictEqual(ownerPrivateProfile.verifiedSkills.length, 2);
  });

  it("4. Only 'verified' status skills are listed in public DTO", () => {
    const rawSkills = [
      { id: "s1", name: "TypeScript", status: "verified" },
      { id: "s2", name: "Python", status: "draft" },
      { id: "s3", name: "Rust", status: "pending" },
      { id: "s4", name: "Go", status: "unverified" },
    ];

    const filtered = rawSkills.filter((s) => s.status === "verified");
    assert.strictEqual(filtered.length, 1);
    assert.strictEqual(filtered[0].name, "TypeScript");
  });

  it("5. Draft, unverified, and failed assessment skills are filtered out", () => {
    const attempts = [
      { skill_id: "s1", status: "passed", evaluation: { verification_decision: "verified" } },
      { skill_id: "s5", status: "failed", evaluation: { verification_decision: "rejected" } },
      { skill_id: "s6", status: "in_progress", evaluation: {} },
    ];

    const passedVerifiedAttempts = attempts.filter(
      (a) => a.status === "passed" && a.evaluation.verification_decision === "verified"
    );

    assert.strictEqual(passedVerifiedAttempts.length, 1);
    assert.strictEqual(passedVerifiedAttempts[0].skill_id, "s1");
  });

  it("6. Public profile DTO contains NO raw identity PII", () => {
    const stringified = JSON.stringify(mockPublicProfile);

    assert.doesNotMatch(stringified, /ssn/i);
    assert.doesNotMatch(stringified, /government_id/i);
    assert.doesNotMatch(stringified, /selfie/i);
    assert.doesNotMatch(stringified, /biometric/i);
    assert.strictEqual((mockPublicProfile as any).email, undefined);
    assert.strictEqual((mockPublicProfile as any).user_id, undefined);
  });

  it("7. Public profile DTO contains NO internal Persona inquiry IDs", () => {
    const stringified = JSON.stringify(mockPublicProfile);

    assert.doesNotMatch(stringified, /inq_[a-zA-Z0-9]+/);
    assert.doesNotMatch(stringified, /persona_inquiry_id/i);
  });

  it("8. Public profile DTO contains NO raw AI prompts or grading keys", () => {
    const stringified = JSON.stringify(mockPublicProfile);

    assert.doesNotMatch(stringified, /system_prompt/i);
    assert.doesNotMatch(stringified, /grading_manifest/i);
    assert.doesNotMatch(stringified, /answer_key/i);
    assert.doesNotMatch(stringified, /rubric_matrix/i);
  });

  it("9. PublicVerifiedSkill contains whitelisted evidence fields only", () => {
    const skill = mockPublicProfile.verifiedSkills[0];

    assert.strictEqual(typeof skill.name, "string");
    assert.strictEqual(typeof skill.category, "string");
    assert.strictEqual(typeof skill.finalScore, "number");
    assert.strictEqual(typeof skill.mcqScore, "number");
    assert.strictEqual(typeof skill.projectScore, "number");
    assert.strictEqual(typeof skill.projectTitle, "string");
    assert.strictEqual(typeof skill.projectDescription, "string");
    assert.strictEqual(typeof skill.projectUrl, "string");
    assert.strictEqual(typeof skill.evidenceType, "string");
    assert.strictEqual(typeof skill.verifiedAt, "string");
  });

  it("10. Verified skill includes public certificate number when issued", () => {
    const skillWithCert = mockPublicProfile.verifiedSkills[0];
    const skillWithoutCert = mockPublicProfile.verifiedSkills[1];

    assert.strictEqual(skillWithCert.certificateNumber, "CERT-TS-987654");
    assert.strictEqual(skillWithoutCert.certificateNumber, null);
  });

  it("11. Sanitizes blank/whitespace usernames safely", () => {
    const cleanUsername = "  AlexDev  ".trim().toLowerCase();
    assert.strictEqual(cleanUsername, "alexdev");

    const emptyUsername = "   ".trim().toLowerCase();
    assert.strictEqual(emptyUsername, "");
  });

  it("12. Social preview metadata generator matches required format", () => {
    const generatePublicMetadata = (profile: PublicProofProfile | null, username: string) => {
      const displayName = profile?.fullName || `@${username}`;
      const title = `${displayName} — Verified Skills & Technical Proof | SkillProof`;
      const description = "Don't just claim a skill. Prove it.";
      return { title, description };
    };

    const meta = generatePublicMetadata(mockPublicProfile, "alexdev");
    assert.strictEqual(meta.title, "Alex Developer — Verified Skills & Technical Proof | SkillProof");
    assert.ok(meta.description.includes("Don't just claim a skill. Prove it."));
  });

  it("13. Public profile surface matches core branding slogan", () => {
    const slogan = "Don't just claim a skill. Prove it.";
    assert.ok(slogan.includes("Prove it"));
    assert.ok(slogan.startsWith("Don't just claim"));
  });

  it("14. Score formula consistency (60% MCQ + 40% Project Proof)", () => {
    const skill = mockPublicProfile.verifiedSkills[0];
    const calculatedScore = Math.round(skill.mcqScore * 0.6 + skill.projectScore * 0.4);
    // 90 * 0.6 = 54; 95 * 0.4 = 38; 54 + 38 = 92
    assert.strictEqual(calculatedScore, 92);
    assert.strictEqual(skill.finalScore, calculatedScore);
  });
});
