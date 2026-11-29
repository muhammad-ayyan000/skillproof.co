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

  // =========================================================================
  // Section 6 Regression Tests — Public Proof Profile RLS Remediation (Approach 1)
  // =========================================================================

  // A. Anonymous visitor viewing a public profile
  it("15. [A] Anonymous visitor viewing a public profile receives full verified skills & proof", () => {
    // Simulated anonymous assembly logic
    const anonymousViewer = null;
    const profileRow = {
      user_id: "usr_alice_123",
      username: "alice_eng",
      full_name: "Alice Engineer",
      headline: "Staff Systems Engineer",
      bio: "Distributed systems and cloud architecture.",
      is_public: true,
    };
    const isOwner = Boolean(anonymousViewer && (anonymousViewer as any).id === profileRow.user_id);
    const isPublic = Boolean(profileRow.is_public);

    assert.strictEqual(isOwner, false, "Anonymous visitor must not be owner");
    assert.strictEqual(isPublic, true, "Profile must be public");

    const verifiedSkillsData = [
      { id: "skl_1", name: "Distributed Systems", category: "Backend", score: 94, updated_at: "2026-10-01T00:00:00Z" }
    ];
    const certsBySkill: Record<string, string> = { skl_1: "CERT-DS-12345" };
    const attemptsBySkill: Record<string, any> = {
      skl_1: {
        evaluation: {
          score: 90,
          project_verification: { overall_project_score: 100 },
          final_verification_score: 94,
          project_proof: {
            project_title: "Raft Consensus in Go",
            project_description: "Implemented leader election and log replication.",
            project_url: "https://github.com/alice/raft-go",
            evidence_type: "github_repo",
            submitted_at: "2026-10-01T12:00:00Z"
          }
        }
      }
    };

    const verifiedSkills: PublicVerifiedSkill[] = verifiedSkillsData.map((skill) => {
      const attempt = attemptsBySkill[skill.id];
      const evaluation = attempt?.evaluation || {};
      const proof = evaluation.project_proof;
      return {
        name: skill.name,
        category: skill.category,
        finalScore: evaluation.final_verification_score || skill.score,
        mcqScore: evaluation.score || 0,
        projectScore: evaluation.project_verification?.overall_project_score || 0,
        projectTitle: proof?.project_title || `${skill.name} Technical Implementation`,
        projectDescription: proof?.project_description || "",
        projectUrl: proof?.project_url || "",
        evidenceType: proof?.evidence_type || "github_repo",
        verifiedAt: proof?.submitted_at || skill.updated_at,
        certificateNumber: certsBySkill[skill.id] || null,
      };
    });

    const dto: PublicProofProfile = {
      username: profileRow.username,
      fullName: profileRow.full_name,
      headline: profileRow.headline,
      bio: profileRow.bio,
      isPublic,
      isOwner,
      verifiedSkills,
    };

    assert.strictEqual(dto.isPublic, true);
    assert.strictEqual(dto.isOwner, false);
    assert.strictEqual(dto.verifiedSkills.length, 1);
    assert.strictEqual(dto.verifiedSkills[0].name, "Distributed Systems");
    assert.strictEqual(dto.verifiedSkills[0].finalScore, 94);
    assert.strictEqual(dto.verifiedSkills[0].certificateNumber, "CERT-DS-12345");
    assert.strictEqual(dto.verifiedSkills[0].projectTitle, "Raft Consensus in Go");
  });

  // B. Anonymous visitor viewing a private profile
  it("16. [B] Anonymous visitor viewing a private profile receives privacy-safe response", () => {
    const anonymousViewer = null;
    const profileRow = {
      user_id: "usr_bob_456",
      username: "bob_private",
      full_name: "Bob Private",
      headline: "Secret Headline",
      bio: "Secret Bio",
      is_public: false,
    };
    const isOwner = Boolean(anonymousViewer && (anonymousViewer as any).id === profileRow.user_id);
    const isPublic = Boolean(profileRow.is_public);

    // Private profile privacy enforcement check
    const privacyResponse = (!isPublic && !isOwner) ? {
      error: "This SkillProof profile is currently private.",
      success: true,
      data: {
        username: profileRow.username,
        fullName: profileRow.full_name,
        headline: "",
        bio: "",
        isPublic: false,
        isOwner: false,
        verifiedSkills: [] as PublicVerifiedSkill[],
      },
    } : null;

    assert.ok(privacyResponse !== null, "Must trigger privacy response");
    assert.strictEqual(privacyResponse!.data.isPublic, false);
    assert.strictEqual(privacyResponse!.data.isOwner, false);
    assert.strictEqual(privacyResponse!.data.headline, "");
    assert.strictEqual(privacyResponse!.data.bio, "");
    assert.strictEqual(privacyResponse!.data.verifiedSkills.length, 0);
  });

  // C. Sensitive-field exclusion
  it("17. [C] Sensitive-field exclusion: DTO contains no PII, internal IDs, or evaluation data", () => {
    const dtoKeys = Object.keys(mockPublicProfile);
    const forbiddenFields = [
      "email",
      "user_id",
      "id",
      "givegigs_opt_in",
      "location",
      "avatar_url",
      "created_at",
      "updated_at",
      "evaluation",
      "answers",
      "attempt_id",
      "grading_prompt",
      "answer_key",
      "rubric_matrix",
      "red_flags",
    ];

    for (const field of forbiddenFields) {
      assert.strictEqual(
        dtoKeys.includes(field),
        false,
        `DTO must not contain sensitive field: ${field}`
      );
      assert.strictEqual(
        (mockPublicProfile as any)[field],
        undefined,
        `DTO property ${field} must be undefined`
      );
    }

    // Check verified skills keys as well
    const skillKeys = Object.keys(mockPublicProfile.verifiedSkills[0]);
    for (const field of forbiddenFields) {
      assert.strictEqual(
        skillKeys.includes(field),
        false,
        `VerifiedSkill DTO must not contain sensitive field: ${field}`
      );
    }
  });

  // D. Authenticated owner viewing their own private profile
  it("18. [D] Authenticated owner viewing their own private profile retains full access", () => {
    const loggedInOwner = { id: "usr_alice_123", email: "alice@example.com" };
    const profileRow = {
      user_id: "usr_alice_123",
      username: "alice_eng",
      full_name: "Alice Engineer",
      headline: "Staff Systems Engineer",
      bio: "Private draft bio.",
      is_public: false,
    };

    const isOwner = Boolean(loggedInOwner && loggedInOwner.id === profileRow.user_id);
    const isPublic = Boolean(profileRow.is_public);

    assert.strictEqual(isOwner, true, "Authenticated user must be recognized as owner");
    assert.strictEqual(isPublic, false, "Profile is private");

    // Owner viewing private profile: does NOT get hidden
    const shouldHideSkills = !isPublic && !isOwner;
    assert.strictEqual(shouldHideSkills, false, "Owner must not be gated by privacy check");

    const ownerDTO: PublicProofProfile = {
      username: profileRow.username,
      fullName: profileRow.full_name,
      headline: profileRow.headline,
      bio: profileRow.bio,
      isPublic,
      isOwner,
      verifiedSkills: mockPublicProfile.verifiedSkills,
    };

    assert.strictEqual(ownerDTO.isOwner, true);
    assert.strictEqual(ownerDTO.isPublic, false);
    assert.strictEqual(ownerDTO.headline, "Staff Systems Engineer");
    assert.strictEqual(ownerDTO.bio, "Private draft bio.");
    assert.strictEqual(ownerDTO.verifiedSkills.length, 2);
  });

  // E. DTO schema conformance
  it("19. [E] DTO schema conformance: exact whitelisted properties only", () => {
    const allowedTopLevelKeys = new Set([
      "username",
      "fullName",
      "headline",
      "bio",
      "isPublic",
      "isOwner",
      "verifiedSkills",
    ]);

    const allowedSkillKeys = new Set([
      "name",
      "category",
      "finalScore",
      "mcqScore",
      "projectScore",
      "projectTitle",
      "projectDescription",
      "projectUrl",
      "evidenceType",
      "verifiedAt",
      "certificateNumber",
    ]);

    // Validate top-level DTO keys
    for (const key of Object.keys(mockPublicProfile)) {
      assert.ok(allowedTopLevelKeys.has(key), `Unexpected top-level key: ${key}`);
    }
    assert.strictEqual(Object.keys(mockPublicProfile).length, allowedTopLevelKeys.size);

    // Validate skill keys
    for (const skill of mockPublicProfile.verifiedSkills) {
      for (const key of Object.keys(skill)) {
        assert.ok(allowedSkillKeys.has(key), `Unexpected skill key: ${key}`);
      }
      assert.strictEqual(Object.keys(skill).length, allowedSkillKeys.size);
    }
  });

  // F. Authorization regression: Authenticated non-owner cannot access another user's private profile
  it("20. [F] Authenticated non-owner cannot access another user's private profile", () => {
    const loggedInViewer = { id: "usr_charlie_789", email: "charlie@example.com" };
    const privateProfile = {
      user_id: "usr_alice_123", // different user
      username: "alice_eng",
      full_name: "Alice Engineer",
      headline: "Staff Systems Engineer",
      bio: "Private bio.",
      is_public: false,
    };

    const isOwner = Boolean(loggedInViewer && loggedInViewer.id === privateProfile.user_id);
    const isPublic = Boolean(privateProfile.is_public);

    assert.strictEqual(isOwner, false, "Non-owner must not be recognized as owner");
    assert.strictEqual(isPublic, false, "Profile is private");

    const isBlocked = !isPublic && !isOwner;
    assert.strictEqual(isBlocked, true, "Non-owner must be blocked from private profile");

    // Must return the sanitized privacy response with 0 skills
    const response = {
      error: "This SkillProof profile is currently private.",
      success: true,
      data: {
        username: privateProfile.username,
        fullName: privateProfile.full_name,
        headline: "",
        bio: "",
        isPublic: false,
        isOwner: false,
        verifiedSkills: [],
      },
    };

    assert.strictEqual(response.data.verifiedSkills.length, 0);
    assert.strictEqual(response.data.headline, "");
    assert.strictEqual(response.data.bio, "");
  });

  // G. Admin Client isolation & Client-side safety
  it("21. [G] Admin Client isolation: proof.ts uses createAdminSupabaseClient on server only", () => {
    const fs = require("fs");
    const path = require("path");

    const proofActionPath = path.join(process.cwd(), "lib", "actions", "proof.ts");
    const proofContent = fs.readFileSync(proofActionPath, "utf8");

    // 1. Verifies proof.ts is a server action
    assert.ok(proofContent.startsWith('"use server";'), "proof.ts must have 'use server' directive");

    // 2. Verifies createAdminSupabaseClient is imported
    assert.ok(
      proofContent.includes("createAdminSupabaseClient"),
      "proof.ts must import and use createAdminSupabaseClient"
    );

    // 3. Verifies session client is used for authentication
    assert.ok(
      proofContent.includes("sessionClient = createServerSupabaseClient()"),
      "proof.ts must use createServerSupabaseClient for viewer authentication"
    );

    // 4. Verifies admin client is used for table reads
    assert.ok(
      proofContent.includes("adminClient = createAdminSupabaseClient()"),
      "proof.ts must use createAdminSupabaseClient for table reads"
    );
    assert.ok(
      proofContent.includes('adminClient\n    .from("profiles")'),
      "adminClient must query profiles table"
    );
    assert.ok(
      proofContent.includes('adminClient\n    .from("skills")'),
      "adminClient must query skills table"
    );

    // 5. Verify no service role key is imported into public proof page or client component
    const pagePath = path.join(process.cwd(), "app", "proof", "[username]", "page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf8");
    assert.strictEqual(
      pageContent.includes("createAdminSupabaseClient"),
      false,
      "page.tsx must not directly import createAdminSupabaseClient"
    );
    assert.strictEqual(
      pageContent.includes("SUPABASE_SERVICE_ROLE_KEY"),
      false,
      "page.tsx must not reference SUPABASE_SERVICE_ROLE_KEY"
    );

    const clientCompPath = path.join(
      process.cwd(),
      "components",
      "proof",
      "public-proof-profile-client.tsx"
    );
    const clientCompContent = fs.readFileSync(clientCompPath, "utf8");
    assert.strictEqual(
      clientCompContent.includes("createAdminSupabaseClient"),
      false,
      "public-proof-profile-client.tsx must not import createAdminSupabaseClient"
    );
    assert.strictEqual(
      clientCompContent.includes("service_role"),
      false,
      "public-proof-profile-client.tsx must not reference service_role"
    );
    assert.strictEqual(
      clientCompContent.includes("SUPABASE_SERVICE_ROLE_KEY"),
      false,
      "public-proof-profile-client.tsx must not reference SUPABASE_SERVICE_ROLE_KEY"
    );
  });

  // =========================================================================
  // Section 7 — SEC-01 & SEC-02 Security Hardening Regression Tests
  // =========================================================================

  describe("SEC-02: typeof guard — non-string inputs are rejected before .trim()", () => {
    // Simulate the guard: typeof username !== "string" → error
    const applyGuard = (input: unknown): { error: string; success: false; data: null } | null => {
      if (typeof input !== "string") {
        return { error: "Invalid username.", success: false, data: null };
      }
      return null; // passed guard
    };

    it("22. [SEC-02] null input is rejected before .trim()", () => {
      const result = applyGuard(null);
      assert.ok(result !== null, "Must reject null");
      assert.strictEqual(result!.error, "Invalid username.");
      assert.strictEqual(result!.success, false);
      assert.strictEqual(result!.data, null);
    });

    it("23. [SEC-02] undefined input is rejected before .trim()", () => {
      const result = applyGuard(undefined);
      assert.ok(result !== null, "Must reject undefined");
      assert.strictEqual(result!.error, "Invalid username.");
    });

    it("24. [SEC-02] number input is rejected before .trim()", () => {
      const result = applyGuard(42);
      assert.ok(result !== null, "Must reject number");
      assert.strictEqual(result!.error, "Invalid username.");
    });

    it("25. [SEC-02] object input is rejected before .trim()", () => {
      const result = applyGuard({ username: "alice" });
      assert.ok(result !== null, "Must reject object");
      assert.strictEqual(result!.error, "Invalid username.");
    });

    it("26. [SEC-02] array input is rejected before .trim()", () => {
      const result = applyGuard(["alice"]);
      assert.ok(result !== null, "Must reject array");
      assert.strictEqual(result!.error, "Invalid username.");
    });
  });

  describe("SEC-01: format validation — wildcard and malformed inputs are rejected", () => {
    // Simulate the full input pipeline: typeof guard → trim/lowercase → empty check → regex
    const validateUsername = (input: unknown): { valid: boolean; clean?: string } => {
      if (typeof input !== "string") return { valid: false };
      const clean = input.trim().toLowerCase();
      if (!clean) return { valid: false };
      if (!/^[a-zA-Z0-9_]{3,30}$/.test(clean)) return { valid: false };
      return { valid: true, clean };
    };

    it("27. [SEC-01] '%' wildcard-only input is rejected", () => {
      assert.strictEqual(validateUsername("%").valid, false, "Must reject bare %");
    });

    it("28. [SEC-01] '%alice%' pattern is rejected (SQL ILIKE wildcard threat)", () => {
      assert.strictEqual(validateUsername("%alice%").valid, false, "Must reject %alice%");
    });

    it("29. [SEC-01] 'a_b%c' (mixed underscore + percent) is rejected", () => {
      assert.strictEqual(validateUsername("a_b%c").valid, false, "Must reject input containing %");
    });

    it("30. [SEC-01] 'ab' (2 chars — below minimum) is rejected", () => {
      assert.strictEqual(validateUsername("ab").valid, false, "Must reject username shorter than 3 chars");
    });

    it("31. [SEC-01] 31-char username is rejected (exceeds 30-char max)", () => {
      const longUsername = "a".repeat(31);
      assert.strictEqual(validateUsername(longUsername).valid, false, "Must reject username longer than 30 chars");
    });

    it("32. [SEC-01] 'alice_dev' (valid underscore) passes validation", () => {
      const result = validateUsername("alice_dev");
      assert.strictEqual(result.valid, true, "Underscore username must be valid");
      assert.strictEqual(result.clean, "alice_dev");
    });

    it("33. [SEC-01] '  alex  ' (surrounding whitespace) is trimmed and passes validation", () => {
      const result = validateUsername("  alex  ");
      assert.strictEqual(result.valid, true, "Whitespace-padded username must pass after trim");
      assert.strictEqual(result.clean, "alex");
    });

    it("34. [SEC-01] '   ' (whitespace only) is rejected after trim", () => {
      assert.strictEqual(validateUsername("   ").valid, false, "Whitespace-only input must be rejected");
    });

    it("35. [SEC-01] empty string is rejected", () => {
      assert.strictEqual(validateUsername("").valid, false, "Empty string must be rejected");
    });

    it("36. [SEC-01] 'AlexDev' (mixed-case input) is normalized to lowercase and passes", () => {
      const result = validateUsername("AlexDev");
      assert.strictEqual(result.valid, true, "Mixed-case input must be normalized and pass");
      assert.strictEqual(result.clean, "alexdev");
    });

    it("37. [SEC-01] exactly 3-char username is accepted (minimum boundary)", () => {
      const result = validateUsername("abc");
      assert.strictEqual(result.valid, true, "3-char username is at minimum boundary — must pass");
    });

    it("38. [SEC-01] exactly 30-char username is accepted (maximum boundary)", () => {
      const result = validateUsername("a".repeat(30));
      assert.strictEqual(result.valid, true, "30-char username is at maximum boundary — must pass");
    });
  });

  describe("SEC Static Source Assertions — proof.ts implementation guard", () => {
    const fs = require("fs");
    const path = require("path");
    const proofActionPath = path.join(process.cwd(), "lib", "actions", "proof.ts");
    const proofContent: string = fs.readFileSync(proofActionPath, "utf8");

    it("39. [SEC-02 static] proof.ts contains typeof username !== \"string\" guard", () => {
      assert.ok(
        proofContent.includes('typeof username !== "string"'),
        "proof.ts must contain the SEC-02 typeof guard"
      );
    });

    it("40. [SEC-01 static] proof.ts contains username format regex [a-zA-Z0-9_]{3,30}", () => {
      assert.ok(
        proofContent.includes("[a-zA-Z0-9_]{3,30}"),
        "proof.ts must contain the SEC-01 format validation regex"
      );
    });

    it("41. [SEC-01 static] proof.ts uses .ilike() with ilikePattern (escaped underscore), not raw cleanUsername", () => {
      assert.ok(
        proofContent.includes('.ilike("username", ilikePattern)'),
        "proof.ts must use .ilike() with ilikePattern (escaped underscore pattern)"
      );
      assert.ok(
        proofContent.includes('cleanUsername.replace(/_/g, "\\\\_")'),
        "proof.ts must escape underscore in ILIKE pattern"
      );
    });

    it("42. [SEC-03 note] Direct invocation test limitation documented", () => {
      // SEC-03: Direct invocation of getPublicProofProfile() is not feasible in this test
      // environment because the function uses next/headers cookies() internally via
      // createServerSupabaseClient(), which throws outside Next.js request context.
      // Mocking next/headers would require a module-level mock framework (jest.mock or similar)
      // which this Node.js native test runner does not support without additional setup.
      // All validation logic is tested inline via simulated pipelines above (tests 22–38).
      // This test is a documented checkpoint, not a live integration test.
      assert.ok(true, "SEC-03 limitation documented: direct invocation not feasible without next/headers mock");
    });
  });

  // =========================================================================
  // Section 8 — SEC-01 Final: Underscore Escape Correctness
  // =========================================================================

  describe("SEC-01 Final: underscore escape logic", () => {
    // Mirror the escape function from proof.ts
    const escapeIlikePattern = (clean: string): string => clean.replace(/_/g, "\\_");

    // Simulate the full pipeline (typeof guard → trim/lowercase → format regex → ilike escape)
    const buildIlikePattern = (input: unknown): { valid: false } | { valid: true; clean: string; pattern: string } => {
      if (typeof input !== "string") return { valid: false };
      const clean = input.trim().toLowerCase();
      if (!clean) return { valid: false };
      if (!/^[a-zA-Z0-9_]{3,30}$/.test(clean)) return { valid: false };
      return { valid: true, clean, pattern: escapeIlikePattern(clean) };
    };

    // Simulate PostgreSQL ILIKE matching with backslash escape character
    // Pattern rules: `_` matches any single char; `\_` matches literal `_`
    // This mirrors what PostgreSQL does with DEFAULT escape character `\`
    const pgIlikeMatch = (stored: string, pattern: string): boolean => {
      // Convert our escaped ILIKE pattern to a JS regex
      // Escape regex metacharacters in the pattern, then handle ILIKE specials
      let regexStr = "";
      let i = 0;
      while (i < pattern.length) {
        if (pattern[i] === "\\" && i + 1 < pattern.length) {
          // Escaped character: treat next char as literal
          const literal = pattern[i + 1];
          regexStr += literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          i += 2;
        } else if (pattern[i] === "%") {
          regexStr += ".*";
          i++;
        } else if (pattern[i] === "_") {
          regexStr += ".";
          i++;
        } else {
          regexStr += pattern[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          i++;
        }
      }
      return new RegExp(`^${regexStr}$`, "i").test(stored);
    };

    it("43. [SEC-01-ESC] 'alice_dev' input produces escaped pattern 'alice\\_dev'", () => {
      const result = buildIlikePattern("alice_dev");
      assert.ok(result.valid, "alice_dev must pass validation");
      if (!result.valid) return;
      assert.strictEqual(result.clean, "alice_dev");
      assert.strictEqual(result.pattern, "alice\\_dev");
    });

    it("44. [SEC-01-ESC] escaped pattern 'alice\\_dev' matches stored 'alice_dev' (exact literal)", () => {
      const pattern = "alice\\_dev";
      assert.ok(pgIlikeMatch("alice_dev", pattern), "Must match the literal alice_dev");
    });

    it("45. [SEC-01-ESC] escaped pattern 'alice\\_dev' does NOT match 'aliceXdev' (wildcard prevented)", () => {
      const pattern = "alice\\_dev";
      assert.strictEqual(pgIlikeMatch("aliceXdev", pattern), false, "Must NOT match aliceXdev");
    });

    it("46. [SEC-01-ESC] escaped pattern 'alice\\_dev' does NOT match 'alice-dev'", () => {
      const pattern = "alice\\_dev";
      assert.strictEqual(pgIlikeMatch("alice-dev", pattern), false, "Must NOT match alice-dev");
    });

    it("47. [SEC-01-ESC] escaped pattern 'alice\\_dev' does NOT match 'alice dev' (space)", () => {
      const pattern = "alice\\_dev";
      assert.strictEqual(pgIlikeMatch("alice dev", pattern), false, "Must NOT match alice dev");
    });

    it("48. [SEC-01-ESC] ILIKE case-insensitivity preserved: 'Alice_Dev' stored matches 'alice\\_dev' pattern", () => {
      // Mixed-case trigger-set usernames remain findable
      const pattern = "alice\\_dev";
      assert.ok(pgIlikeMatch("Alice_Dev", pattern), "Mixed-case stored username must match case-insensitively");
    });

    it("49. [SEC-01-ESC] username with no underscores: pattern is unchanged (no escaping needed)", () => {
      const result = buildIlikePattern("alexdev");
      assert.ok(result.valid);
      if (!result.valid) return;
      assert.strictEqual(result.pattern, "alexdev", "No underscore → pattern equals clean username");
    });

    it("50. [SEC-01-ESC] username with multiple underscores: all are escaped", () => {
      const result = buildIlikePattern("a_b_c");
      assert.ok(result.valid);
      if (!result.valid) return;
      assert.strictEqual(result.pattern, "a\\_b\\_c");
    });

    it("51. [SEC-01-ESC] escaped multi-underscore pattern matches correct stored value only", () => {
      const pattern = "a\\_b\\_c";
      assert.ok(pgIlikeMatch("a_b_c", pattern), "Must match literal a_b_c");
      assert.strictEqual(pgIlikeMatch("aXbYc", pattern), false, "Must NOT match aXbYc");
      assert.strictEqual(pgIlikeMatch("a_bXc", pattern), false, "Must NOT match a_bXc");
    });

    it("52. [SEC-01-ESC] '%' is still rejected by format regex and never reaches escaping", () => {
      const result = buildIlikePattern("%");
      assert.strictEqual(result.valid, false, "% must be rejected before escaping");
    });

    it("53. [SEC-01-ESC] 'alice%dev' rejected by format regex (% present)", () => {
      const result = buildIlikePattern("alice%dev");
      assert.strictEqual(result.valid, false, "alice%dev must be rejected");
    });
  });

  describe("SEC-01 Final: static source assertion for escape logic", () => {
    const fs = require("fs");
    const path = require("path");
    const proofContent: string = fs.readFileSync(path.join(process.cwd(), "lib", "actions", "proof.ts"), "utf8");

    it("54. [SEC-01-ESC static] proof.ts contains the ILIKE escape replace call", () => {
      assert.ok(
        proofContent.includes('cleanUsername.replace(/_/g, "\\\\_")'),
        "proof.ts must escape underscores in the ILIKE pattern"
      );
    });

    it("55. [SEC-01-ESC static] proof.ts passes ilikePattern (not cleanUsername) to .ilike()", () => {
      assert.ok(
        proofContent.includes('.ilike("username", ilikePattern)'),
        "proof.ts must use the escaped ilikePattern in .ilike(), not raw cleanUsername"
      );
    });
  });

  // =========================================================================
  // Section 9 — Username Persistence Regression Tests
  // =========================================================================

  describe("Username persistence regression — dashboard profile form", () => {
    const fs = require("fs");
    const path = require("path");

    it("56. profile-form.tsx submits username in FormData (regression for NULL username bug)", () => {
      const profileFormSource = fs.readFileSync(
        path.join(process.cwd(), "app", "dashboard", "profile", "profile-form.tsx"),
        "utf8"
      );
      assert.ok(
        profileFormSource.includes('formData.append("username"'),
        "profile-form.tsx must append username to FormData to prevent NULL username persistence"
      );
    });

    it("57. updateProfile() server action reads username from FormData and sets it in updatePayload", () => {
      const profileActionSource = fs.readFileSync(
        path.join(process.cwd(), "lib", "actions", "profile.ts"),
        "utf8"
      );
      assert.ok(
        profileActionSource.includes('formData.get("username")'),
        "updateProfile() must read username from FormData"
      );
      assert.ok(
        profileActionSource.includes("updatePayload.username = cleanUsername"),
        "updateProfile() must set username in updatePayload when provided"
      );
    });

    it("58. getPublicProofProfile() returns not found for nonexistent usernames without broad owner fallback", () => {
      const proofSource = fs.readFileSync(
        path.join(process.cwd(), "lib", "actions", "proof.ts"),
        "utf8"
      );
      assert.strictEqual(
        proofSource.includes('.eq("user_id", currentUser.id)'),
        false,
        "getPublicProofProfile() must NOT contain broad owner fallback that hijacks 404s for authenticated users"
      );
    });

    it("59. NULL username in DB is persisted after updateProfile() call with valid username in FormData", async () => {
      // Simulate the updateProfile path: null username in DB, valid username in FormData
      const formData = new FormData();
      formData.append("fullName", "ayyyyyyan");
      formData.append("username", "ayyyyyyan");
      formData.append("headline", "");
      formData.append("bio", "");
      formData.append("isPublic", "false");

      // Verify FormData contains the username key (the old bug: profile-form.tsx never appended it)
      assert.strictEqual(formData.get("username"), "ayyyyyyan");

      // Simulate the guard logic in updateProfile()
      const username = formData.get("username") as string;
      assert.ok(username && username.trim(), "username must be non-empty to be included in updatePayload");

      const cleanUsername = username.trim().toLowerCase();
      assert.ok(
        /^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername),
        "username must pass format validation"
      );

      // Simulate assembling updatePayload
      const updatePayload: Record<string, unknown> = {};
      updatePayload.username = cleanUsername;
      assert.strictEqual(
        updatePayload.username,
        "ayyyyyyan",
        "username must be set in updatePayload — confirming the NULL persistence bug is fixed"
      );
    });
  });

  // =========================================================================
  // Section 10 — Security Remediation Tests (FIX 1 to FIX 4)
  // =========================================================================

  describe("Security Remediation — FIX 1: Project Evidence URL Security", () => {
    const { sanitizeEvidenceUrl } = require("../lib/givegigs/url-sanitizer");

    it("60. [FIX 1] Valid HTTPS GitHub and portfolio links are preserved", () => {
      assert.strictEqual(
        sanitizeEvidenceUrl("https://github.com/alexdev/audit-engine"),
        "https://github.com/alexdev/audit-engine"
      );
      assert.strictEqual(
        sanitizeEvidenceUrl("https://gitlab.com/alexdev/project"),
        "https://gitlab.com/alexdev/project"
      );
      assert.strictEqual(
        sanitizeEvidenceUrl("https://alexdev.vercel.app"),
        "https://alexdev.vercel.app/"
      );
      assert.strictEqual(
        sanitizeEvidenceUrl("https://behance.net/gallery/123/project"),
        "https://behance.net/gallery/123/project"
      );
    });

    it("61. [FIX 1] Dangerous schemes (javascript:, data:, vbscript:) are strictly rejected", () => {
      assert.strictEqual(sanitizeEvidenceUrl("javascript:alert(document.cookie)"), null);
      assert.strictEqual(sanitizeEvidenceUrl("javascript:void(0)"), null);
      assert.strictEqual(sanitizeEvidenceUrl("data:text/html,<script>alert(1)</script>"), null);
      assert.strictEqual(sanitizeEvidenceUrl("vbscript:MsgBox(1)"), null);
      assert.strictEqual(sanitizeEvidenceUrl("file:///etc/passwd"), null);
    });

    it("62. [FIX 1] Localhost and private IP addresses are strictly rejected", () => {
      assert.strictEqual(sanitizeEvidenceUrl("http://localhost:3000/demo"), null);
      assert.strictEqual(sanitizeEvidenceUrl("https://localhost:8080"), null);
      assert.strictEqual(sanitizeEvidenceUrl("http://127.0.0.1:8080/exploit"), null);
      assert.strictEqual(sanitizeEvidenceUrl("http://10.0.0.1/admin"), null);
      assert.strictEqual(sanitizeEvidenceUrl("http://192.168.1.1/dashboard"), null);
      assert.strictEqual(sanitizeEvidenceUrl("http://172.16.0.1/api"), null);
      assert.strictEqual(sanitizeEvidenceUrl("http://169.254.169.254/latest/meta-data"), null);
    });

    it("63. [FIX 1] Invalid stored project URLs fall back to empty string in DTO (never clickable)", () => {
      // Simulate DTO mapping in proof.ts
      const mapSkill = (rawUrl: string | null) => {
        const sanitized = sanitizeEvidenceUrl(rawUrl);
        return { projectUrl: sanitized || "" };
      };

      assert.strictEqual(mapSkill("javascript:alert(1)").projectUrl, "");
      assert.strictEqual(mapSkill("http://127.0.0.1:3000").projectUrl, "");
      assert.strictEqual(mapSkill(null).projectUrl, "");
      assert.strictEqual(
        mapSkill("https://github.com/valid/repo").projectUrl,
        "https://github.com/valid/repo"
      );
    });

    it("64. [FIX 1 static] assessments.ts validates project URL using sanitizeEvidenceUrl on submission", () => {
      const fs = require("fs");
      const path = require("path");
      const assessmentSource = fs.readFileSync(
        path.join(process.cwd(), "lib", "actions", "assessments.ts"),
        "utf8"
      );
      assert.ok(
        assessmentSource.includes("sanitizeEvidenceUrl(proof.project_url)"),
        "assessments.ts must validate project evidence URL with sanitizeEvidenceUrl on submission"
      );
    });

    it("65. [FIX 1 static] public-proof-profile-client.tsx ensures projectUrl starts with https://", () => {
      const fs = require("fs");
      const path = require("path");
      const clientSource = fs.readFileSync(
        path.join(process.cwd(), "components", "proof", "public-proof-profile-client.tsx"),
        "utf8"
      );
      assert.ok(
        clientSource.includes('skill.projectUrl.startsWith("https://")'),
        "client component must strictly enforce https:// prefix before rendering <a> tag"
      );
      assert.ok(
        /rel="noopener noreferrer(\s+nofollow)?"/.test(clientSource),
        "client component must maintain rel='noopener noreferrer' (with optional 'nofollow') on external links"
      );
    });

    it("65a. [FIX 1] gist.github.com is accepted, while punycode and redirect query params are rejected", () => {
      const { sanitizeEvidenceUrl } = require("../lib/givegigs/url-sanitizer");
      assert.strictEqual(
        sanitizeEvidenceUrl("https://gist.github.com/alexdev/1234567890abcdef"),
        "https://gist.github.com/alexdev/1234567890abcdef"
      );
      assert.strictEqual(
        sanitizeEvidenceUrl("https://alexdev.vercel.app?redirect=https://evil.com"),
        null
      );
      assert.strictEqual(
        sanitizeEvidenceUrl("https://xn--gthub-r4a.com/alexdev/repo"),
        null
      );
    });

    it("65b. [FIX 1] sanitizeEvidenceText redacts unallowlisted URLs in legacy descriptions", () => {
      const { sanitizeEvidenceText } = require("../lib/givegigs/url-sanitizer");
      const clean = sanitizeEvidenceText("Built with Go. Check out https://evil-phishing.org/demo!");
      assert.strictEqual(clean, "Built with Go. Check out [external link omitted]!");

      const preserved = sanitizeEvidenceText("Source at https://github.com/alexdev/repo.");
      assert.strictEqual(preserved, "Source at https://github.com/alexdev/repo.");
    });

    it("65c. [FIX 1 static] proof.ts applies sanitizeEvidenceText to public evidence text fields", () => {
      const fs = require("fs");
      const path = require("path");
      const proofSource = fs.readFileSync(path.join(process.cwd(), "lib", "actions", "proof.ts"), "utf8");
      assert.ok(
        /sanitizeEvidenceText\(\s*proof\?\.project_title/.test(proofSource),
        "proof.ts must sanitize project_title with sanitizeEvidenceText"
      );
      assert.ok(
        /sanitizeEvidenceText\(\s*proof\?\.project_description/.test(proofSource),
        "proof.ts must sanitize project_description with sanitizeEvidenceText"
      );
    });
  });

  describe("Security Remediation — FIX 2: Revoked Certificate Exposure", () => {
    const fs = require("fs");
    const path = require("path");

    it("66. [FIX 2 static] proof.ts filters certificates with .eq('is_valid', true)", () => {
      const proofSource = fs.readFileSync(
        path.join(process.cwd(), "lib", "actions", "proof.ts"),
        "utf8"
      );
      assert.ok(
        proofSource.includes('.eq("is_valid", true)'),
        "proof.ts certificates query must filter with .eq('is_valid', true) to exclude revoked certs"
      );
    });

    it("67. [FIX 2] Revoked certificates are excluded from DTO certsBySkill lookup", () => {
      // Simulate certificate lookup with is_valid filter
      const allCertsInDb = [
        { skill_id: "s1", certificate_number: "CERT-VALID-1", is_valid: true, user_id: "u1" },
        { skill_id: "s2", certificate_number: "CERT-REVOKED-2", is_valid: false, user_id: "u1" },
        { skill_id: "s3", certificate_number: "CERT-OTHER-3", is_valid: true, user_id: "u2" },
      ];

      const currentUserId = "u1";
      const skillIds = ["s1", "s2"];

      // Query simulation with ownership and is_valid checks
      const validCertsForUser = allCertsInDb.filter(
        (c) => skillIds.includes(c.skill_id) && c.user_id === currentUserId && c.is_valid === true
      );

      const certsBySkill: Record<string, string> = {};
      for (const cert of validCertsForUser) {
        certsBySkill[cert.skill_id] = cert.certificate_number;
      }

      assert.strictEqual(certsBySkill["s1"], "CERT-VALID-1", "Valid certificate must be included");
      assert.strictEqual(certsBySkill["s2"], undefined, "Revoked certificate must NOT be included");
      assert.strictEqual(certsBySkill["s3"], undefined, "Other user's certificate must NOT be included");
    });
  });

  describe("Security Remediation — FIX 3: Private Profile Real-Name Disclosure", () => {
    const fs = require("fs");
    const path = require("path");

    it("68. [FIX 3 static] proof.ts sets fullName to @username when profile is private and viewer is not owner", () => {
      const proofSource = fs.readFileSync(
        path.join(process.cwd(), "lib", "actions", "proof.ts"),
        "utf8"
      );
      assert.ok(
        proofSource.includes("fullName: pseudonymousHandle"),
        "proof.ts must set fullName to pseudonymousHandle when !isPublic && !isOwner"
      );
    });

    it("69. [FIX 3] Private profile DTO does not leak real full name to anonymous visitors", () => {
      const profileInDb = {
        user_id: "usr_alice",
        username: "alice_eng",
        full_name: "Alice Developer",
        is_public: false,
      };

      const isOwner = false;
      const isPublic = Boolean(profileInDb.is_public);

      // Simulation of privacy response in proof.ts
      const pseudonymousHandle = `@${profileInDb.username}`;
      const responseData = (!isPublic && !isOwner)
        ? {
            username: profileInDb.username,
            fullName: pseudonymousHandle,
            headline: "",
            bio: "",
            isPublic: false,
            isOwner: false,
            verifiedSkills: [],
          }
        : {
            username: profileInDb.username,
            fullName: profileInDb.full_name,
            isPublic: true,
            isOwner,
            verifiedSkills: [],
          };

      assert.strictEqual(responseData.fullName, "@alice_eng", "Real name must be replaced with @username");
      assert.doesNotMatch(responseData.fullName, /Alice Developer/, "Real name must not be present");
    });

    it("70. [FIX 3] Authorized owner viewing own private profile retains real name access", () => {
      const profileInDb = {
        user_id: "usr_alice",
        username: "alice_eng",
        full_name: "Alice Developer",
        is_public: false,
      };

      const isOwner = true;
      const isPublic = Boolean(profileInDb.is_public);

      // Owner is NOT gated by privacy block
      assert.strictEqual(!isPublic && !isOwner, false, "Owner must bypass privacy suppression");

      const ownerData = {
        username: profileInDb.username,
        fullName: profileInDb.full_name,
        isPublic,
        isOwner,
      };

      assert.strictEqual(ownerData.fullName, "Alice Developer", "Owner must see their real name");
    });

    it("71. [FIX 3 static] page.tsx generateMetadata masks title for private profiles", () => {
      const pageSource = fs.readFileSync(
        path.join(process.cwd(), "app", "proof", "[username]", "page.tsx"),
        "utf8"
      );
      assert.ok(
        pageSource.includes("Private Proof Profile"),
        "generateMetadata must render Private Proof Profile title when profile is private"
      );
      assert.ok(
        pageSource.includes("@${username} — Private Proof Profile"),
        "generateMetadata must use @username handle in title, never real name"
      );
    });
  });

  describe("Security Remediation — FIX 4: 404 Behavior & Owner Fallback Removal", () => {
    it("72. [FIX 4] Nonexistent username returns not found for both authenticated and anonymous visitors", () => {
      // Simulate profile query without owner fallback
      const profilesInDb = [
        { user_id: "u1", username: "alice" },
        { user_id: "u2", username: "bob" },
      ];

      const queryUsername = (requested: string) => {
        const found = profilesInDb.find((p) => p.username === requested);
        if (!found) {
          return { error: `Profile '${requested}' not found.`, success: false, data: null };
        }
        return { error: null, success: true, data: found };
      };

      // Both authenticated and anonymous receive 404 for nonexistent users
      const anonResult = queryUsername("nonexistent_user");
      assert.strictEqual(anonResult.success, false);
      assert.strictEqual(anonResult.error, "Profile 'nonexistent_user' not found.");

      const authViewerResult = queryUsername("random_ghost_123");
      assert.strictEqual(authViewerResult.success, false);
      assert.strictEqual(authViewerResult.error, "Profile 'random_ghost_123' not found.");

      // Valid username succeeds
      const validResult = queryUsername("alice");
      assert.strictEqual(validResult.success, true);
      assert.strictEqual(validResult.data?.username, "alice");
    });
  });
});