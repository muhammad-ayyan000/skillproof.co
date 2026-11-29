import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  authenticatePartnerRequest,
  generatePartnerApiKeyMaterial,
  hashPartnerApiKey,
  timingSafeHashMatch,
  GIVEGIGS_HEADER_NAME,
  _setTestAdminClient,
} from "../lib/givegigs/auth";
import {
  sanitizeEvidenceUrl,
  sanitizeEvidenceText,
} from "../lib/givegigs/url-sanitizer";
import {
  checkPartnerRateLimit,
  _resetRateLimitStoreForTesting,
  isDurableRateLimiterConfigured,
  RATE_LIMIT_LUA_SCRIPT,
  TTL_SECONDS,
  WINDOW_SECONDS,
} from "../lib/givegigs/rate-limit";
import { getGiveGigsWorkerProfile } from "../lib/givegigs/profile-service";
import { getGiveGigsCertificate } from "../lib/givegigs/certificate-service";
import { GET as getProfileRoute } from "../app/api/partners/givegigs/profiles/[username]/route";
import { GET as getCertificateRoute } from "../app/api/partners/givegigs/certificates/[certificateNumber]/route";

/**
 * SkillProof × GiveGigs Phase 2 Partner API Test Suite
 *
 * Covers all 16 required test scenarios:
 * 1. Missing API key (401)
 * 2. Invalid API key (401)
 * 3. Expired key (401)
 * 4. Revoked key (401)
 * 5. Valid key (200 / success)
 * 6. Public profile with consent enabled (200 + verified skills)
 * 7. Public profile with consent disabled (404)
 * 8. Private profile with consent enabled (404)
 * 9. Unverified skills excluded (only 'verified' status included)
 * 10. Evidence URL sanitization (safe allowlisted URLs kept, dangerous/malformed URLs blocked)
 * 11. Valid certificate (200 + sanitized DTO)
 * 12. Invalid/revoked certificate (404)
 * 13. Certificate belonging to non-consenting worker (404)
 * 14. Rate limit enforcement (429 + Retry-After)
 * 15. No private data leakage (PII, user_id, answers excluded)
 * 16. Database failures and safe error responses (500)
 */

describe("SkillProof × GiveGigs Phase 2 — Secure Partner API", () => {
  const { rawKey: testRawKey, keyHash: testKeyHash } = generatePartnerApiKeyMaterial("GiveGigs");

  const originalFetch = global.fetch;

  beforeEach(() => {
    _resetRateLimitStoreForTesting();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    _setTestAdminClient(null);
    _resetRateLimitStoreForTesting();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  // Helper to construct mock NextRequest
  function makeRequest(path: string, apiKey?: string): NextRequest {
    const headers: Record<string, string> = {};
    if (apiKey) {
      headers[GIVEGIGS_HEADER_NAME] = apiKey;
    }
    return new NextRequest(`https://skiillproof.com${path}`, { headers });
  }

  // Helper to build mock Supabase admin client
  function createMockAdminClient(overrides: {
    partnerKeys?: any[];
    profiles?: any[];
    skills?: any[];
    attempts?: any[];
    certificates?: any[];
    dbError?: string | null;
  }) {
    const {
      partnerKeys = [
        {
          id: "key_1",
          partner_name: "GiveGigs",
          key_hash: testKeyHash,
          expires_at: null,
          revoked_at: null,
          last_used_at: null,
        },
      ],
      profiles = [],
      skills = [],
      attempts = [],
      certificates = [],
      dbError = null,
    } = overrides;

    return {
      from(table: string) {
        let filters: Record<string, any> = {};
        let inFilters: Record<string, any[]> = {};

        const queryObj: any = {
          select(_cols: string) {
            return queryObj;
          },
          eq(col: string, val: any) {
            filters[col] = val;
            return queryObj;
          },
          in(col: string, vals: any[]) {
            inFilters[col] = vals;
            return queryObj;
          },
          ilike(col: string, pattern: string) {
            filters[`${col}_ilike`] = pattern;
            return queryObj;
          },
          order(_col: string, _opts: any) {
            return queryObj;
          },
          update(_payload: any) {
            return {
              eq(_col: string, _val: any) {
                return Promise.resolve({ error: null });
              },
            };
          },
          async maybeSingle() {
            if (dbError) return { data: null, error: { message: dbError } };

            if (table === "partner_api_keys") {
              const match = partnerKeys.find((k) => k.key_hash === filters.key_hash);
              return { data: match || null, error: null };
            }

            if (table === "profiles") {
              let match: any = null;
              if (filters.user_id) {
                match = profiles.find((p) => p.user_id === filters.user_id);
              } else if (filters.username_ilike) {
                const search = filters.username_ilike.replace(/\\_/g, "_").toLowerCase();
                match = profiles.find((p) => p.username.toLowerCase() === search);
              }
              return { data: match || null, error: null };
            }

            if (table === "certificates") {
              const match = certificates.find((c) => c.certificate_number === filters.certificate_number);
              return { data: match || null, error: null };
            }

            return { data: null, error: null };
          },
          async then(resolve: any) {
            if (dbError) {
              return resolve({ data: null, error: { message: dbError } });
            }

            if (table === "skills") {
              let res = skills.filter((s) => s.user_id === filters.user_id);
              if (filters.status) res = res.filter((s) => s.status === filters.status);
              return resolve({ data: res, error: null });
            }

            if (table === "assessment_attempts") {
              let res = attempts.filter((a) => a.user_id === filters.user_id);
              if (inFilters.skill_id) res = res.filter((a) => inFilters.skill_id.includes(a.skill_id));
              if (filters.status) res = res.filter((a) => a.status === filters.status);
              return resolve({ data: res, error: null });
            }

            if (table === "certificates") {
              let res = certificates.filter((c) => c.user_id === filters.user_id);
              if (inFilters.skill_id) res = res.filter((c) => inFilters.skill_id.includes(c.skill_id));
              if (filters.is_valid !== undefined) res = res.filter((c) => c.is_valid === filters.is_valid);
              return resolve({ data: res, error: null });
            }

            return resolve({ data: [], error: null });
          },
        };

        return queryObj;
      },
    };
  }

  // =========================================================================
  // Section 1: Authentication Scenarios (Phase 2B)
  // =========================================================================

  it("1. Missing API key returns 401 Unauthorized", async () => {
    const req = makeRequest("/api/partners/givegigs/profiles/alexdev");
    const mockDb = createMockAdminClient({});
    const auth = await authenticatePartnerRequest(req, mockDb);

    assert.strictEqual(auth.authenticated, false);
    if (!auth.authenticated) {
      assert.strictEqual(auth.statusCode, 401);
      assert.strictEqual(auth.error, "Unauthorized");
    }
  });

  it("2. Invalid API key returns 401 Unauthorized", async () => {
    const req = makeRequest("/api/partners/givegigs/profiles/alexdev", "gg_live_invalidkey12345678901234567890");
    const mockDb = createMockAdminClient({});
    const auth = await authenticatePartnerRequest(req, mockDb);

    assert.strictEqual(auth.authenticated, false);
    if (!auth.authenticated) {
      assert.strictEqual(auth.statusCode, 401);
      assert.strictEqual(auth.message, "Invalid or missing API key.");
    }
  });

  it("3. Expired key returns 401 Unauthorized", async () => {
    const expiredHash = hashPartnerApiKey("gg_live_expiredkey12345678901234567890");
    const mockDb = createMockAdminClient({
      partnerKeys: [
        {
          id: "key_exp",
          partner_name: "GiveGigs",
          key_hash: expiredHash,
          expires_at: new Date(Date.now() - 10000).toISOString(), // expired in past
          revoked_at: null,
          last_used_at: null,
        },
      ],
    });

    const req = makeRequest("/api/partners/givegigs/profiles/alexdev", "gg_live_expiredkey12345678901234567890");
    const auth = await authenticatePartnerRequest(req, mockDb);

    assert.strictEqual(auth.authenticated, false);
    if (!auth.authenticated) {
      assert.strictEqual(auth.statusCode, 401);
    }
  });

  it("4. Revoked key returns 401 Unauthorized", async () => {
    const revokedHash = hashPartnerApiKey("gg_live_revokedkey12345678901234567890");
    const mockDb = createMockAdminClient({
      partnerKeys: [
        {
          id: "key_rev",
          partner_name: "GiveGigs",
          key_hash: revokedHash,
          expires_at: null,
          revoked_at: new Date().toISOString(), // revoked
          last_used_at: null,
        },
      ],
    });

    const req = makeRequest("/api/partners/givegigs/profiles/alexdev", "gg_live_revokedkey12345678901234567890");
    const auth = await authenticatePartnerRequest(req, mockDb);

    assert.strictEqual(auth.authenticated, false);
    if (!auth.authenticated) {
      assert.strictEqual(auth.statusCode, 401);
    }
  });

  it("5. Valid key authenticates successfully", async () => {
    const mockDb = createMockAdminClient({});
    const req = makeRequest("/api/partners/givegigs/profiles/alexdev", testRawKey);
    const auth = await authenticatePartnerRequest(req, mockDb);

    assert.strictEqual(auth.authenticated, true);
    if (auth.authenticated) {
      assert.strictEqual(auth.partnerName, "GiveGigs");
      assert.strictEqual(auth.keyHash, testKeyHash);
    }
  });

  it("5a. Key with length < 16 characters returns 401 Unauthorized immediately before hashing", async () => {
    const mockDb = createMockAdminClient({});
    const req = makeRequest("/api/partners/givegigs/profiles/alexdev", "short_key_123");
    const auth = await authenticatePartnerRequest(req, mockDb);

    assert.strictEqual(auth.authenticated, false);
    if (!auth.authenticated) {
      assert.strictEqual(auth.statusCode, 401);
      assert.strictEqual(auth.message, "Invalid or missing API key.");
    }
  });

  it("5b. Key with length > 128 characters returns 401 Unauthorized immediately (DoS prevention)", async () => {
    const mockDb = createMockAdminClient({});
    const oversizedKey = "k".repeat(129);
    const req = makeRequest("/api/partners/givegigs/profiles/alexdev", oversizedKey);
    const auth = await authenticatePartnerRequest(req, mockDb);

    assert.strictEqual(auth.authenticated, false);
    if (!auth.authenticated) {
      assert.strictEqual(auth.statusCode, 401);
      assert.strictEqual(auth.message, "Invalid or missing API key.");
    }
  });

  // =========================================================================
  // Section 2: Profile Endpoint Scenarios (Phase 2C)
  // =========================================================================

  const mockPublicConsentingWorker = {
    user_id: "usr_alice",
    username: "alice_dev",
    full_name: "Alice Developer",
    headline: "Staff Systems Engineer",
    bio: "Distributed systems and Rust.",
    is_public: true,
    givegigs_opt_in: true,
  };

  const mockSkills = [
    { id: "skl_1", user_id: "usr_alice", name: "Distributed Systems", category: "Backend", score: 95, status: "verified", updated_at: "2026-10-01T00:00:00Z" },
    { id: "skl_2", user_id: "usr_alice", name: "Python Scripting", category: "Scripting", score: 80, status: "draft", updated_at: "2026-10-02T00:00:00Z" },
    { id: "skl_3", user_id: "usr_alice", name: "Unverified Go", category: "Backend", score: 70, status: "unverified", updated_at: "2026-10-03T00:00:00Z" },
  ];

  const mockAttempts = [
    {
      skill_id: "skl_1",
      user_id: "usr_alice",
      status: "passed",
      evaluation: {
        score: 90,
        final_verification_score: 95,
        project_verification: { overall_project_score: 100 },
        project_proof: {
          project_title: "Raft Consensus in Rust",
          project_description: "Implemented leader election and log replication.",
          project_url: "https://github.com/alice/raft-rust",
          evidence_type: "github_repo",
          submitted_at: "2026-10-01T12:00:00Z",
        },
      },
      submitted_at: "2026-10-01T12:00:00Z",
      updated_at: "2026-10-01T12:00:00Z",
    },
  ];

  const mockCerts = [
    {
      skill_id: "skl_1",
      user_id: "usr_alice",
      certificate_number: "SP-2026-RUST1234",
      is_valid: true,
      skill_name: "Distributed Systems",
      category: "Backend",
      final_score: 95,
      mcq_score: 90,
      project_score: 100,
      project_title: "Raft Consensus in Rust",
      project_description: "Leader election engine",
      project_url: "https://github.com/alice/raft-rust",
      evidence_type: "github_repo",
      issue_date: "2026-10-01T12:00:00Z",
    },
  ];

  it("6. Public profile with GiveGigs consent enabled returns 200 + verified skills", async () => {
    const mockDb = createMockAdminClient({
      profiles: [mockPublicConsentingWorker],
      skills: mockSkills,
      attempts: mockAttempts,
      certificates: mockCerts,
    });

    const result = await getGiveGigsWorkerProfile("alice_dev", mockDb);

    assert.strictEqual(result.success, true);
    assert.ok(result.worker);
    assert.strictEqual(result.worker.username, "alice_dev");
    assert.strictEqual(result.worker.fullName, "Alice Developer");
    assert.strictEqual(result.worker.verifiedSkills.length, 1);
    assert.strictEqual(result.worker.verifiedSkills[0].name, "Distributed Systems");
    assert.strictEqual(result.worker.verifiedSkills[0].verificationStatus, "verified");
    assert.strictEqual(result.worker.verifiedSkills[0].certificateNumber, "SP-2026-RUST1234");
  });

  it("7. Public profile with GiveGigs consent disabled returns 404 (non-disclosing)", async () => {
    const mockDb = createMockAdminClient({
      profiles: [
        {
          ...mockPublicConsentingWorker,
          givegigs_opt_in: false, // NOT opted in
        },
      ],
    });

    const result = await getGiveGigsWorkerProfile("alice_dev", mockDb);

    assert.strictEqual(result.success, false);
    assert.strictEqual(result.notFound, true);
  });

  it("8. Private profile with GiveGigs consent enabled returns 404 (privacy protected)", async () => {
    const mockDb = createMockAdminClient({
      profiles: [
        {
          ...mockPublicConsentingWorker,
          is_public: false, // Private profile
          givegigs_opt_in: true,
        },
      ],
    });

    const result = await getGiveGigsWorkerProfile("alice_dev", mockDb);

    assert.strictEqual(result.success, false);
    assert.strictEqual(result.notFound, true);
  });

  it("9. Unverified, draft, and failed skills are strictly excluded from response", async () => {
    const mockDb = createMockAdminClient({
      profiles: [mockPublicConsentingWorker],
      skills: mockSkills, // contains 1 verified, 1 draft, 1 unverified
      attempts: mockAttempts,
      certificates: mockCerts,
    });

    const result = await getGiveGigsWorkerProfile("alice_dev", mockDb);

    assert.strictEqual(result.success, true);
    assert.ok(result.worker);
    // Only the 1 verified skill should be present
    assert.strictEqual(result.worker.verifiedSkills.length, 1);
    assert.strictEqual(result.worker.verifiedSkills[0].name, "Distributed Systems");

    const returnedNames = result.worker.verifiedSkills.map((s) => s.name);
    assert.strictEqual(returnedNames.includes("Python Scripting"), false);
    assert.strictEqual(returnedNames.includes("Unverified Go"), false);
  });

  // =========================================================================
  // Section 3: Evidence URL Sanitization (Phase 2C)
  // =========================================================================

  it("10. Evidence URL sanitization enforces allowlist and purges dangerous schemes", () => {
    // Permitted hosts
    assert.strictEqual(
      sanitizeEvidenceUrl("https://github.com/alice/project"),
      "https://github.com/alice/project"
    );
    assert.strictEqual(
      sanitizeEvidenceUrl("http://gitlab.com/alice/project"),
      "https://gitlab.com/alice/project" // upgraded to https
    );
    assert.strictEqual(
      sanitizeEvidenceUrl("https://my-app.vercel.app"),
      "https://my-app.vercel.app/"
    );
    assert.strictEqual(
      sanitizeEvidenceUrl("https://behance.net/gallery/123/art"),
      "https://behance.net/gallery/123/art"
    );

    // Dangerous schemes
    assert.strictEqual(sanitizeEvidenceUrl("javascript:alert(1)"), null);
    assert.strictEqual(sanitizeEvidenceUrl("data:text/html,<script>alert(1)</script>"), null);
    assert.strictEqual(sanitizeEvidenceUrl("file:///etc/passwd"), null);

    // Private / SSRF targets
    assert.strictEqual(sanitizeEvidenceUrl("https://localhost:3000/repo"), null);
    assert.strictEqual(sanitizeEvidenceUrl("http://127.0.0.1:8080/repo"), null);
    assert.strictEqual(sanitizeEvidenceUrl("http://169.254.169.254/latest/meta-data/"), null);
    assert.strictEqual(sanitizeEvidenceUrl("http://192.168.1.1/admin"), null);

    // Malformed / unsupported hosts
    assert.strictEqual(sanitizeEvidenceUrl("not-a-valid-url"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://evil-unsupported-domain.com/hack"), null);
    assert.strictEqual(sanitizeEvidenceUrl(""), null);
    assert.strictEqual(sanitizeEvidenceUrl(null), null);
  });

  it("10a. gist.github.com is accepted as valid evidence host while maintaining strictness", () => {
    assert.strictEqual(
      sanitizeEvidenceUrl("https://gist.github.com/alice/1234567890abcdef"),
      "https://gist.github.com/alice/1234567890abcdef"
    );
    assert.strictEqual(
      sanitizeEvidenceUrl("http://gist.github.com/alice/1234567890abcdef"),
      "https://gist.github.com/alice/1234567890abcdef"
    );
    // Disallowed gist subdomains or spoofing
    assert.strictEqual(sanitizeEvidenceUrl("https://evil.gist.github.com/hack"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://gist.github.com.attacker.com"), null);
  });

  it("10b. Deceptive hostnames, punycode, and redirect query parameters are strictly rejected", () => {
    // Punycode / IDN homograph attacks
    assert.strictEqual(sanitizeEvidenceUrl("https://xn--gthub-r4a.com/alice/project"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://alex.xn--vercel-4ya.app/demo"), null);

    // Deceptive hostname syntax
    assert.strictEqual(sanitizeEvidenceUrl("https://.github.com/repo"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://github.com./repo"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://github.com..evil.com"), null);

    // Redirect parameters on allowlisted hosts
    assert.strictEqual(sanitizeEvidenceUrl("https://my-app.vercel.app?redirect=https://evil.com"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://my-app.vercel.app?next=https://evil.com"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://my-app.vercel.app?url=https://evil.com"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://github.com/login?return_to=https://evil.com"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://linkedin.com/redir?url=https://evil.com"), null);
    assert.strictEqual(sanitizeEvidenceUrl("https://my-app.vercel.app?dest=//evil.com"), null);

    // Normal query parameters on allowlisted hosts remain preserved
    assert.strictEqual(
      sanitizeEvidenceUrl("https://github.com/alice/project?tab=readme"),
      "https://github.com/alice/project?tab=readme"
    );
    assert.strictEqual(
      sanitizeEvidenceUrl("https://gitlab.com/alice/project?view=simple"),
      "https://gitlab.com/alice/project?view=simple"
    );
  });

  it("10c. sanitizeEvidenceText neutralizes unsupported URLs while preserving text and supported URLs", () => {
    // Normal text without links
    assert.strictEqual(
      sanitizeEvidenceText("Implemented deterministic consensus algorithm with Raft."),
      "Implemented deterministic consensus algorithm with Raft."
    );

    // Allowlisted URL within text is preserved
    assert.strictEqual(
      sanitizeEvidenceText("See repository at https://github.com/alice/raft for benchmarks."),
      "See repository at https://github.com/alice/raft for benchmarks."
    );

    // Unsupported/malicious URL is redacted
    assert.strictEqual(
      sanitizeEvidenceText("Check my live demo at https://evil-phishing.com/app now."),
      "Check my live demo at [external link omitted] now."
    );

    // URL with trailing sentence punctuation correctly preserves punctuation
    assert.strictEqual(
      sanitizeEvidenceText("Check out https://unsupported-site.org/hack!"),
      "Check out [external link omitted]!"
    );

    // Dangerous schemes in text are redacted
    assert.strictEqual(
      sanitizeEvidenceText("Click javascript:alert(1) or data:text/html,hack"),
      "Click [external link omitted] or [external link omitted]"
    );
  });

  it("10d. [static] assessments.ts enforces title and description URL restrictions on submission", () => {
    const fs = require("fs");
    const path = require("path");
    const source = fs.readFileSync(path.join(process.cwd(), "lib", "actions", "assessments.ts"), "utf8");

    assert.ok(
      source.includes("proof.project_title") && source.includes("Project title must not contain URLs"),
      "assessments.ts must reject titles containing URLs"
    );
    assert.ok(
      source.includes("proof.project_description") && source.includes("Project description must not contain external URLs"),
      "assessments.ts must reject descriptions containing unapproved external URLs"
    );
  });

  it("10e. Non-allowlisted stored project URLs preserve verified skill and certificate validity with null projectUrl", async () => {
    const workerWithUnsupportedUrl = {
      user_id: "usr_unsupported",
      username: "bob_dev",
      full_name: "Bob Developer",
      headline: "Backend Engineer",
      bio: "Systems programmer",
      is_public: true,
      givegigs_opt_in: true,
    };

    const mockDb = createMockAdminClient({
      profiles: [workerWithUnsupportedUrl],
      skills: [
        {
          id: "skill_unsupported",
          user_id: "usr_unsupported",
          name: "Rust Core",
          category: "Backend Systems",
          score: 90,
          status: "verified",
          updated_at: "2026-10-01T00:00:00.000Z",
        },
      ],
      attempts: [
        {
          skill_id: "skill_unsupported",
          user_id: "usr_unsupported",
          status: "passed",
          evaluation: {
            score: 90,
            final_verification_score: 90,
            project_proof: {
              project_title: "Rust Engine https://evil.com/leak",
              project_description: "Built a fast engine. Visit https://evil-unsupported.org/demo for more.",
              project_url: "https://evil-unsupported.org/demo",
              evidence_type: "github_repo",
              submitted_at: "2026-10-01T00:00:00.000Z",
            },
            project_verification: {
              overall_project_score: 90,
            },
          },
          submitted_at: "2026-10-01T00:00:00.000Z",
          updated_at: "2026-10-01T00:00:00.000Z",
        },
      ],
      certificates: [
        {
          certificate_number: "SP-2026-UNSUPPORTED",
          user_id: "usr_unsupported",
          skill_id: "skill_unsupported",
          skill_name: "Rust Core",
          category: "Backend Systems",
          final_score: 90,
          mcq_score: 90,
          project_score: 90,
          project_title: "Rust Engine https://evil.com/leak",
          project_description: "Built a fast engine. Visit https://evil-unsupported.org/demo for more.",
          project_url: "https://evil-unsupported.org/demo",
          evidence_type: "github_repo",
          issue_date: "2026-10-01T00:00:00.000Z",
          is_valid: true,
        },
      ],
    });

    // 1. Verify GiveGigs worker profile returns 200 with skill intact, projectUrl null, and description sanitized
    const profileResult = await getGiveGigsWorkerProfile("bob_dev", mockDb);
    assert.strictEqual(profileResult.success, true);
    assert.ok(profileResult.worker);
    assert.strictEqual(profileResult.worker.verifiedSkills.length, 1);
    const verifiedSkill = profileResult.worker.verifiedSkills[0];
    assert.strictEqual(verifiedSkill.verificationStatus, "verified");
    assert.strictEqual(verifiedSkill.projectUrl, null, "Unsupported URL must be converted to null");
    assert.ok(
      verifiedSkill.projectTitle.includes("[external link omitted]"),
      "Unsupported link in title must be redacted"
    );
    assert.ok(
      verifiedSkill.projectDescription.includes("[external link omitted]"),
      "Unsupported link in description must be redacted"
    );

    // 2. Verify GiveGigs certificate returns 200 with status valid, projectUrl null, and description sanitized
    const certResult = await getGiveGigsCertificate("SP-2026-UNSUPPORTED", mockDb);
    assert.strictEqual(certResult.success, true);
    assert.ok(certResult.certificate);
    assert.strictEqual(certResult.certificate.status, "valid");
    assert.strictEqual(certResult.certificate.projectUrl, null, "Unsupported URL must be converted to null");
    assert.ok(
      certResult.certificate.projectTitle?.includes("[external link omitted]"),
      "Unsupported link in title must be redacted"
    );
    assert.ok(
      certResult.certificate.projectDescription?.includes("[external link omitted]"),
      "Unsupported link in description must be redacted"
    );
  });

  it("10f. Brand and official domain clarity: skiillproof.com domain and SkillProof brand name", () => {
    const fs = require("fs");
    const path = require("path");

    // Root layout metadataBase
    const layoutSource = fs.readFileSync(path.join(process.cwd(), "app", "layout.tsx"), "utf8");
    assert.ok(
      layoutSource.includes('metadataBase: new URL("https://skiillproof.com")'),
      "app/layout.tsx must configure metadataBase with https://skiillproof.com"
    );
    assert.ok(
      layoutSource.includes("SkillProof"),
      "Brand name must be SkillProof"
    );

    // Footer brand & domain
    const footerSource = fs.readFileSync(path.join(process.cwd(), "components", "layout", "landing-footer.tsx"), "utf8");
    assert.ok(
      footerSource.includes("skiillproof.com"),
      "landing-footer.tsx must identify skiillproof.com as official domain"
    );
    assert.ok(
      footerSource.includes("SkillProof"),
      "landing-footer.tsx must maintain SkillProof brand name"
    );

    // Proof page canonical
    const proofSource = fs.readFileSync(path.join(process.cwd(), "app", "proof", "[username]", "page.tsx"), "utf8");
    assert.ok(
      proofSource.includes("https://skiillproof.com/proof/"),
      "proof/[username]/page.tsx must use https://skiillproof.com for canonical metadata"
    );
  });

  // =========================================================================
  // Section 4: Certificate Endpoint Scenarios (Phase 2D)
  // =========================================================================

  it("11. Valid certificate for consenting public worker returns 200 + sanitized DTO", async () => {
    const mockDb = createMockAdminClient({
      profiles: [mockPublicConsentingWorker],
      certificates: mockCerts,
    });

    const result = await getGiveGigsCertificate("SP-2026-RUST1234", mockDb);

    assert.strictEqual(result.success, true);
    assert.ok(result.certificate);
    assert.strictEqual(result.certificate.certificateNumber, "SP-2026-RUST1234");
    assert.strictEqual(result.certificate.recipientName, "Alice Developer");
    assert.strictEqual(result.certificate.skillName, "Distributed Systems");
    assert.strictEqual(result.certificate.status, "valid");
    assert.strictEqual(result.certificate.finalScore, 95);
  });

  it("12. Invalid or revoked certificate returns 404 (non-disclosing)", async () => {
    const revokedCerts = [
      {
        ...mockCerts[0],
        certificate_number: "SP-2026-REVOKED1",
        is_valid: false, // Revoked certificate
      },
    ];

    const mockDb = createMockAdminClient({
      profiles: [mockPublicConsentingWorker],
      certificates: revokedCerts,
    });

    // Revoked certificate
    const resultRevoked = await getGiveGigsCertificate("SP-2026-REVOKED1", mockDb);
    assert.strictEqual(resultRevoked.success, false);
    assert.strictEqual(resultRevoked.notFound, true);

    // Non-existent certificate
    const resultNonExistent = await getGiveGigsCertificate("SP-2026-DOESNOTEXIST", mockDb);
    assert.strictEqual(resultNonExistent.success, false);
    assert.strictEqual(resultNonExistent.notFound, true);
  });

  it("13. Certificate belonging to a non-consenting or private worker returns 404", async () => {
    const nonConsentingProfile = {
      ...mockPublicConsentingWorker,
      givegigs_opt_in: false, // Not opted in
    };

    const mockDb = createMockAdminClient({
      profiles: [nonConsentingProfile],
      certificates: mockCerts,
    });

    const result = await getGiveGigsCertificate("SP-2026-RUST1234", mockDb);

    assert.strictEqual(result.success, false);
    assert.strictEqual(result.notFound, true);
  });

  // =========================================================================
  // Section 5: Rate Limiting Scenarios (Phase 2E)
  // =========================================================================

  it("14. Key-specific rate limit triggers 429 after exceeding 100 requests", async () => {
    const testKey = "hash_rate_limit_test_12345678901234567890123456789012345678901234";

    // Perform 10 requests with custom limit of 10
    for (let i = 0; i < 10; i++) {
      const res = await checkPartnerRateLimit(testKey, 10);
      assert.strictEqual(res.allowed, true);
      assert.strictEqual(res.limit, 10);
    }

    // 11th request must be rejected
    const blockedRes = await checkPartnerRateLimit(testKey, 10);
    assert.strictEqual(blockedRes.allowed, false);
    assert.strictEqual(blockedRes.remaining, 0);
    assert.ok(blockedRes.resetInSeconds > 0 && blockedRes.resetInSeconds <= 60);
  });

  it("14a. Lua script structure verifies atomic INCR, conditional EXPIRE on counter creation, and count return", () => {
    assert.ok(
      RATE_LIMIT_LUA_SCRIPT.includes("redis.call('INCR', KEYS[1])"),
      "Lua script must atomically execute INCR"
    );
    assert.ok(
      RATE_LIMIT_LUA_SCRIPT.includes("if current == 1 then"),
      "Lua script must only set EXPIRE on first counter creation"
    );
    assert.ok(
      RATE_LIMIT_LUA_SCRIPT.includes("redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))"),
      "Lua script must set TTL via EXPIRE"
    );
    assert.ok(
      RATE_LIMIT_LUA_SCRIPT.includes("return current"),
      "Lua script must return incremented count"
    );
    assert.strictEqual(TTL_SECONDS, 120, "TTL must be 120 seconds");
    assert.strictEqual(WINDOW_SECONDS, 60, "Window must be 60 seconds");
  });

  it("14b. Upstash EVAL first request atomically sets counter, configures 120s TTL, and decrements quota", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock_secret_token";

    let capturedUrl = "";
    let capturedMethod = "";
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: any = null;

    global.fetch = (async (input: any, init?: any) => {
      capturedUrl = String(input);
      capturedMethod = init?.method || "GET";
      capturedHeaders = init?.headers || {};
      capturedBody = JSON.parse(init?.body || "[]");

      return {
        ok: true,
        json: async () => ({ result: 1 }),
      } as any;
    }) as any;

    const res = await checkPartnerRateLimit(testKeyHash, 100);

    assert.strictEqual(capturedUrl, "https://mock-redis.upstash.io");
    assert.strictEqual(capturedMethod, "POST");
    assert.strictEqual(capturedHeaders["Authorization"], "Bearer mock_secret_token");
    assert.strictEqual(capturedHeaders["Content-Type"], "application/json");

    assert.ok(Array.isArray(capturedBody));
    assert.strictEqual(capturedBody[0], "EVAL");
    assert.strictEqual(capturedBody[1], RATE_LIMIT_LUA_SCRIPT);
    assert.strictEqual(capturedBody[2], "1");
    assert.ok(capturedBody[3].startsWith(`gg_ratelimit:${testKeyHash}:`));
    assert.strictEqual(capturedBody[4], "120");

    assert.strictEqual(res.allowed, true);
    assert.strictEqual(res.limit, 100);
    assert.strictEqual(res.remaining, 99);
    assert.strictEqual(res.isDurable, true);
    assert.strictEqual(res.serviceUnavailable, false);
  });

  it("14c. Upstash EVAL subsequent requests return incremented count and enforce quota limit", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock_secret_token";

    // Request 50 of 100
    global.fetch = (async () => ({
      ok: true,
      json: async () => ({ result: 50 }),
    })) as any;

    const res50 = await checkPartnerRateLimit(testKeyHash, 100);
    assert.strictEqual(res50.allowed, true);
    assert.strictEqual(res50.remaining, 50);

    // Request 100 of 100 (at limit)
    global.fetch = (async () => ({
      ok: true,
      json: async () => ({ result: 100 }),
    })) as any;

    const res100 = await checkPartnerRateLimit(testKeyHash, 100);
    assert.strictEqual(res100.allowed, true);
    assert.strictEqual(res100.remaining, 0);

    // Request 101 of 100 (exceeded)
    global.fetch = (async () => ({
      ok: true,
      json: async () => ({ result: 101 }),
    })) as any;

    const res101 = await checkPartnerRateLimit(testKeyHash, 100);
    assert.strictEqual(res101.allowed, false);
    assert.strictEqual(res101.remaining, 0);
  });

  it("14d. Upstash EVAL malformed responses in production fail closed with serviceUnavailable=true", async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      (process.env as any).NODE_ENV = "production";
      process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
      process.env.UPSTASH_REDIS_REST_TOKEN = "mock_secret_token";

      // Case 1: non-numeric result
      global.fetch = (async () => ({
        ok: true,
        json: async () => ({ result: "not-a-number" }),
      })) as any;

      const resBadResult = await checkPartnerRateLimit(testKeyHash);
      assert.strictEqual(resBadResult.allowed, false);
      assert.strictEqual(resBadResult.serviceUnavailable, true);

      // Case 2: error payload from Redis
      global.fetch = (async () => ({
        ok: true,
        json: async () => ({ error: "ERR Error running script" }),
      })) as any;

      const resErrorPayload = await checkPartnerRateLimit(testKeyHash);
      assert.strictEqual(resErrorPayload.allowed, false);
      assert.strictEqual(resErrorPayload.serviceUnavailable, true);

      // Case 3: missing result
      global.fetch = (async () => ({
        ok: true,
        json: async () => ({}),
      })) as any;

      const resEmpty = await checkPartnerRateLimit(testKeyHash);
      assert.strictEqual(resEmpty.allowed, false);
      assert.strictEqual(resEmpty.serviceUnavailable, true);
    } finally {
      (process.env as any).NODE_ENV = originalEnv;
    }
  });

  it("14e. Upstash EVAL Redis HTTP and network errors in production fail closed with serviceUnavailable=true", async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      (process.env as any).NODE_ENV = "production";
      process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
      process.env.UPSTASH_REDIS_REST_TOKEN = "mock_secret_token";

      // Case 1: HTTP 500 error from Upstash
      global.fetch = (async () => ({
        ok: false,
        status: 500,
      })) as any;

      const resHttp500 = await checkPartnerRateLimit(testKeyHash);
      assert.strictEqual(resHttp500.allowed, false);
      assert.strictEqual(resHttp500.serviceUnavailable, true);

      // Case 2: Network fetch failure (e.g. DNS timeout, connection reset)
      global.fetch = (async () => {
        throw new Error("Redis connection reset by peer");
      }) as any;

      const resNetworkError = await checkPartnerRateLimit(testKeyHash);
      assert.strictEqual(resNetworkError.allowed, false);
      assert.strictEqual(resNetworkError.serviceUnavailable, true);
    } finally {
      (process.env as any).NODE_ENV = originalEnv;
    }
  });

  it("14f. Upstash EVAL network failure in non-production safely falls back to in-memory store", async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      (process.env as any).NODE_ENV = "test";
      process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
      process.env.UPSTASH_REDIS_REST_TOKEN = "mock_secret_token";

      global.fetch = (async () => {
        throw new Error("Network transient glitch in dev");
      }) as any;

      const res = await checkPartnerRateLimit(testKeyHash, 100);
      assert.strictEqual(res.allowed, true);
      assert.strictEqual(res.isDurable, false);
      assert.strictEqual(res.serviceUnavailable, false);
      assert.strictEqual(res.remaining, 99);
    } finally {
      (process.env as any).NODE_ENV = originalEnv;
    }
  });

  it("14g. Production mode strictly forbids in-memory fallback even when Redis is unconfigured", async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      (process.env as any).NODE_ENV = "production";
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;

      const res = await checkPartnerRateLimit(testKeyHash);
      assert.strictEqual(res.allowed, false);
      assert.strictEqual(res.isDurable, false);
      assert.strictEqual(res.serviceUnavailable, true);
    } finally {
      (process.env as any).NODE_ENV = originalEnv;
    }
  });

  // =========================================================================
  // Section 6: Data Leakage Prevention (Phase 2F / Strict Rules)
  // =========================================================================

  it("15. Response payloads strictly exclude PII, internal IDs, answers, and AI prompts", async () => {
    const mockDb = createMockAdminClient({
      profiles: [
        {
          ...mockPublicConsentingWorker,
          email: "alice@secret-domain.com",
          created_at: "2026-01-01",
        },
      ],
      skills: mockSkills,
      attempts: mockAttempts,
      certificates: mockCerts,
    });

    const profileRes = await getGiveGigsWorkerProfile("alice_dev", mockDb);
    const certRes = await getGiveGigsCertificate("SP-2026-RUST1234", mockDb);

    const profileJson = JSON.stringify(profileRes);
    const certJson = JSON.stringify(certRes);

    const forbiddenTerms = [
      "alice@secret-domain.com",
      "usr_alice",
      "skl_1",
      "system_prompt",
      "answer_key",
      "grading_manifest",
      "raw_answers",
      "persona_inquiry_id",
      "red_flags",
    ];

    for (const term of forbiddenTerms) {
      assert.strictEqual(
        profileJson.includes(term),
        false,
        `Profile payload must not leak sensitive term: ${term}`
      );
      assert.strictEqual(
        certJson.includes(term),
        false,
        `Certificate payload must not leak sensitive term: ${term}`
      );
    }
  });

  // =========================================================================
  // Section 7: Database Error Handling (Phase 2F)
  // =========================================================================

  it("16. Database failure returns safe 500 error without exposing internal traces", async () => {
    const mockDb = createMockAdminClient({
      dbError: "Connection terminated unexpectedly by host",
    });

    const profileRes = await getGiveGigsWorkerProfile("alice_dev", mockDb);
    assert.strictEqual(profileRes.success, false);
    assert.strictEqual(profileRes.error, "Database query failure.");

    const certRes = await getGiveGigsCertificate("SP-2026-RUST1234", mockDb);
    assert.strictEqual(certRes.success, false);
    assert.strictEqual(certRes.error, "Database query failure.");
  });

  // =========================================================================
  // Section 8: Cryptographic Timing Comparison & Key Provisioning
  // =========================================================================

  it("17. TimingSafe comparison behaves deterministically and rejects mismatched inputs", () => {
    const hashA = "a".repeat(64);
    const hashB = "a".repeat(64);
    const hashC = "a".repeat(63) + "b";
    const hashD = "short";

    assert.strictEqual(timingSafeHashMatch(hashA, hashB), true);
    assert.strictEqual(timingSafeHashMatch(hashA, hashC), false);
    assert.strictEqual(timingSafeHashMatch(hashA, hashD), false);
  });

  it("18. Key provisioning material generates 64-hex SHA-256 digest matching DB constraint", () => {
    const { rawKey, keyHash, partnerName } = generatePartnerApiKeyMaterial("GiveGigs");

    assert.ok(rawKey.startsWith("gg_live_"), "Raw key must start with gg_live_");
    assert.strictEqual(keyHash.length, 64, "Key hash must be 64 characters");
    assert.ok(/^[a-f0-9]{64}$/.test(keyHash), "Key hash must be valid hexadecimal");
    assert.strictEqual(partnerName, "GiveGigs");
  });

  // =========================================================================
  // Section 9: Next.js Route Handler Integration Tests (Fix 3 Remediation)
  // =========================================================================

  function setupRouteHandlerMockDb() {
    const mockDb = createMockAdminClient({
      partnerKeys: [
        {
          id: "key_active_1",
          partner_name: "GiveGigs",
          key_hash: testKeyHash,
          expires_at: null,
          revoked_at: null,
          last_used_at: null,
        },
        {
          id: "key_expired_1",
          partner_name: "GiveGigs",
          key_hash: hashPartnerApiKey("gg_live_expired_key_long_enough_12345"),
          expires_at: new Date(Date.now() - 10000).toISOString(),
          revoked_at: null,
          last_used_at: null,
        },
        {
          id: "key_revoked_1",
          partner_name: "GiveGigs",
          key_hash: hashPartnerApiKey("gg_live_revoked_key_long_enough_12345"),
          expires_at: null,
          revoked_at: new Date().toISOString(),
          last_used_at: null,
        },
      ],
      profiles: [
        mockPublicConsentingWorker,
        {
          user_id: "usr_bob",
          username: "bob_private",
          full_name: "Bob Private",
          is_public: false,
          givegigs_opt_in: true,
        },
        {
          user_id: "usr_charlie",
          username: "charlie_no_consent",
          full_name: "Charlie NoConsent",
          is_public: true,
          givegigs_opt_in: false,
        },
      ],
      skills: mockSkills,
      attempts: mockAttempts,
      certificates: [
        ...mockCerts,
        {
          skill_id: "skl_2",
          user_id: "usr_charlie",
          certificate_number: "SP-2026-NOCONSENT",
          is_valid: true,
          skill_name: "Python Scripting",
          category: "Scripting",
          final_score: 80,
          issue_date: "2026-10-02T12:00:00Z",
        },
        {
          skill_id: "skl_1",
          user_id: "usr_alice",
          certificate_number: "SP-2026-REVOKED",
          is_valid: false,
          skill_name: "Distributed Systems",
          category: "Backend",
          final_score: 95,
          issue_date: "2026-10-01T12:00:00Z",
        },
      ],
    });
    _setTestAdminClient(mockDb);
    return mockDb;
  }

  it("RH-1. Valid key + consenting profile -> 200 with complete worker DTO and rate limit headers", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/profiles/alice_dev", testRawKey);
    const res = await getProfileRoute(req, { params: { username: "alice_dev" } });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("x-ratelimit-limit"), "100");
    assert.ok(res.headers.get("x-ratelimit-remaining"));
    assert.ok(res.headers.get("x-ratelimit-reset"));

    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.worker.username, "alice_dev");
    assert.strictEqual(data.worker.fullName, "Alice Developer");
    assert.strictEqual(data.worker.verifiedSkills.length, 1);
    assert.strictEqual(data.worker.verifiedSkills[0].name, "Distributed Systems");
  });

  it("RH-2. Missing API key -> 401 Unauthorized with no-cache headers", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/profiles/alice_dev"); // no key
    const res = await getProfileRoute(req, { params: { username: "alice_dev" } });

    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
    assert.strictEqual(res.headers.get("pragma"), "no-cache");
    assert.strictEqual(res.headers.get("expires"), "0");

    const data = await res.json();
    assert.strictEqual(data.error, "Unauthorized");
    assert.strictEqual(data.message, "Invalid or missing API key.");
  });

  it("RH-3. Invalid API key -> 401 Unauthorized with no-cache headers", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/profiles/alice_dev", "gg_live_unrecognized_key_1234567890");
    const res = await getProfileRoute(req, { params: { username: "alice_dev" } });

    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
    const data = await res.json();
    assert.strictEqual(data.error, "Unauthorized");
  });

  it("RH-4. Expired API key -> 401 Unauthorized with no-cache headers", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/profiles/alice_dev", "gg_live_expired_key_long_enough_12345");
    const res = await getProfileRoute(req, { params: { username: "alice_dev" } });

    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
    const data = await res.json();
    assert.strictEqual(data.error, "Unauthorized");
  });

  it("RH-5. Revoked API key -> 401 Unauthorized with no-cache headers", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/profiles/alice_dev", "gg_live_revoked_key_long_enough_12345");
    const res = await getProfileRoute(req, { params: { username: "alice_dev" } });

    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
    const data = await res.json();
    assert.strictEqual(data.error, "Unauthorized");
  });

  it("RH-6. Non-consenting profile (givegigs_opt_in = false) -> 404 Not Found", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/profiles/charlie_no_consent", testRawKey);
    const res = await getProfileRoute(req, { params: { username: "charlie_no_consent" } });

    assert.strictEqual(res.status, 404);
    const data = await res.json();
    assert.strictEqual(data.error, "Not Found");
    assert.strictEqual(data.message, "Worker profile not found or unavailable.");
  });

  it("RH-7. Private profile (is_public = false) -> 404 Not Found", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/profiles/bob_private", testRawKey);
    const res = await getProfileRoute(req, { params: { username: "bob_private" } });

    assert.strictEqual(res.status, 404);
    const data = await res.json();
    assert.strictEqual(data.error, "Not Found");
    assert.strictEqual(data.message, "Worker profile not found or unavailable.");
  });

  it("RH-8. Missing or empty username parameter -> 400 Bad Request", async () => {
    setupRouteHandlerMockDb();
    const req1 = makeRequest("/api/partners/givegigs/profiles/empty", testRawKey);
    const res1 = await getProfileRoute(req1, { params: { username: "" } });
    assert.strictEqual(res1.status, 400);
    const data1 = await res1.json();
    assert.strictEqual(data1.error, "Bad Request");

    const req2 = makeRequest("/api/partners/givegigs/profiles/whitespace", testRawKey);
    const res2 = await getProfileRoute(req2, { params: { username: "   " } });
    assert.strictEqual(res2.status, 400);
    const data2 = await res2.json();
    assert.strictEqual(data2.error, "Bad Request");
  });

  it("RH-9. Missing or empty certificate number parameter -> 400 Bad Request", async () => {
    setupRouteHandlerMockDb();
    const req1 = makeRequest("/api/partners/givegigs/certificates/empty", testRawKey);
    const res1 = await getCertificateRoute(req1, { params: { certificateNumber: "" } });
    assert.strictEqual(res1.status, 400);
    const data1 = await res1.json();
    assert.strictEqual(data1.error, "Bad Request");

    const req2 = makeRequest("/api/partners/givegigs/certificates/whitespace", testRawKey);
    const res2 = await getCertificateRoute(req2, { params: { certificateNumber: "   " } });
    assert.strictEqual(res2.status, 400);
    const data2 = await res2.json();
    assert.strictEqual(data2.error, "Bad Request");
  });

  it("RH-10. Valid certificate -> 200 with sanitized certificate DTO", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/certificates/SP-2026-RUST1234", testRawKey);
    const res = await getCertificateRoute(req, { params: { certificateNumber: "SP-2026-RUST1234" } });

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.certificate.certificateNumber, "SP-2026-RUST1234");
    assert.strictEqual(data.certificate.skillName, "Distributed Systems");
    assert.strictEqual(data.certificate.projectUrl, "https://github.com/alice/raft-rust");
  });

  it("RH-11. Non-consenting worker certificate -> 404 Not Found", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/certificates/SP-2026-NOCONSENT", testRawKey);
    const res = await getCertificateRoute(req, { params: { certificateNumber: "SP-2026-NOCONSENT" } });

    assert.strictEqual(res.status, 404);
    const data = await res.json();
    assert.strictEqual(data.error, "Not Found");
    assert.strictEqual(data.message, "Certificate not found or unavailable.");
  });

  it("RH-12. Revoked certificate -> 404 Not Found", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/certificates/SP-2026-REVOKED", testRawKey);
    const res = await getCertificateRoute(req, { params: { certificateNumber: "SP-2026-REVOKED" } });

    assert.strictEqual(res.status, 404);
    const data = await res.json();
    assert.strictEqual(data.error, "Not Found");
    assert.strictEqual(data.message, "Certificate not found or unavailable.");
  });

  it("RH-13. Rate limit exceeded -> 429 Too Many Requests with Retry-After and rate limit headers", async () => {
    setupRouteHandlerMockDb();
    const req = makeRequest("/api/partners/givegigs/profiles/alice_dev", testRawKey);

    // Consume the 100 quota in memory
    for (let i = 0; i < 100; i++) {
      const interim = await getProfileRoute(req, { params: { username: "alice_dev" } });
      assert.strictEqual(interim.status, 200);
    }

    // 101st request must trigger 429
    const blockedRes = await getProfileRoute(req, { params: { username: "alice_dev" } });
    assert.strictEqual(blockedRes.status, 429);
    assert.ok(blockedRes.headers.get("retry-after"));
    assert.strictEqual(blockedRes.headers.get("x-ratelimit-remaining"), "0");
    assert.strictEqual(blockedRes.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");

    const data = await blockedRes.json();
    assert.strictEqual(data.error, "Too Many Requests");
  });

  it("RH-14. Rate limiter unavailable in production -> 503 Service Unavailable with no-cache headers", async () => {
    setupRouteHandlerMockDb();
    const originalEnv = process.env.NODE_ENV;
    try {
      (process.env as any).NODE_ENV = "production";
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;

      const req = makeRequest("/api/partners/givegigs/profiles/alice_dev", testRawKey);
      const res = await getProfileRoute(req, { params: { username: "alice_dev" } });

      assert.strictEqual(res.status, 503);
      assert.strictEqual(res.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
      assert.strictEqual(res.headers.get("pragma"), "no-cache");
      assert.strictEqual(res.headers.get("expires"), "0");

      const data = await res.json();
      assert.strictEqual(data.error, "Service Unavailable");
      assert.strictEqual(data.message, "Rate limiting service is temporarily unavailable.");

      // Also verify on certificate route
      const certReq = makeRequest("/api/partners/givegigs/certificates/SP-2026-RUST1234", testRawKey);
      const certRes = await getCertificateRoute(certReq, { params: { certificateNumber: "SP-2026-RUST1234" } });
      assert.strictEqual(certRes.status, 503);
    } finally {
      (process.env as any).NODE_ENV = originalEnv;
    }
  });

  it("RH-14b. Rate limiter EVAL error or network timeout in production returns 503 on route handlers", async () => {
    setupRouteHandlerMockDb();
    const originalEnv = process.env.NODE_ENV;
    try {
      (process.env as any).NODE_ENV = "production";
      process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
      process.env.UPSTASH_REDIS_REST_TOKEN = "mock_secret_token";

      // Mock Redis fetch network failure
      global.fetch = (async () => {
        throw new Error("Upstash Redis connection reset by peer");
      }) as any;

      const req = makeRequest("/api/partners/givegigs/profiles/alice_dev", testRawKey);
      const res = await getProfileRoute(req, { params: { username: "alice_dev" } });

      assert.strictEqual(res.status, 503);
      assert.strictEqual(res.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
      assert.strictEqual(res.headers.get("pragma"), "no-cache");
      assert.strictEqual(res.headers.get("expires"), "0");

      const data = await res.json();
      assert.strictEqual(data.error, "Service Unavailable");
      assert.strictEqual(data.message, "Rate limiting service is temporarily unavailable.");
    } finally {
      (process.env as any).NODE_ENV = originalEnv;
    }
  });

  it("RH-15. Response headers verified across route handlers (no-store, no-cache, must-revalidate)", async () => {
    setupRouteHandlerMockDb();

    // 200 response
    const req200 = makeRequest("/api/partners/givegigs/profiles/alice_dev", testRawKey);
    const res200 = await getProfileRoute(req200, { params: { username: "alice_dev" } });
    assert.strictEqual(res200.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
    assert.strictEqual(res200.headers.get("pragma"), "no-cache");
    assert.strictEqual(res200.headers.get("expires"), "0");

    // 400 response
    const res400 = await getProfileRoute(req200, { params: { username: "" } });
    assert.strictEqual(res400.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");

    // 401 response
    const req401 = makeRequest("/api/partners/givegigs/profiles/alice_dev");
    const res401 = await getProfileRoute(req401, { params: { username: "alice_dev" } });
    assert.strictEqual(res401.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");

    // 404 response
    const req404 = makeRequest("/api/partners/givegigs/profiles/nonexistent_usr", testRawKey);
    const res404 = await getProfileRoute(req404, { params: { username: "nonexistent_usr" } });
    assert.strictEqual(res404.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
  });

  it("RH-16. Ensure sensitive data (email, user_id, raw answers, internal IDs) is NOT present in any route response body", async () => {
    setupRouteHandlerMockDb();

    const profileReq = makeRequest("/api/partners/givegigs/profiles/alice_dev", testRawKey);
    const profileRes = await getProfileRoute(profileReq, { params: { username: "alice_dev" } });
    const profileBody = await profileRes.text();

    const certReq = makeRequest("/api/partners/givegigs/certificates/SP-2026-RUST1234", testRawKey);
    const certRes = await getCertificateRoute(certReq, { params: { certificateNumber: "SP-2026-RUST1234" } });
    const certBody = await certRes.text();

    const sensitiveTerms = [
      "alice@secret-domain.com",
      "usr_alice",
      "skl_1",
      "system_prompt",
      "answer_key",
      "grading_manifest",
      "raw_answers",
      "persona_inquiry_id",
      "red_flags",
    ];

    for (const term of sensitiveTerms) {
      assert.strictEqual(
        profileBody.includes(term),
        false,
        `Route response body for profile must not leak: ${term}`
      );
      assert.strictEqual(
        certBody.includes(term),
        false,
        `Route response body for certificate must not leak: ${term}`
      );
    }
  });

  // =========================================================================
  // Section 11 — Step 2: API, Public Profile & Partner Documentation Regression Suite
  // =========================================================================

  describe("Step 2: API, Public Profile & Partner Documentation Regression Suite", () => {
    const fs = require("fs");
    const path = require("path");

    it("STEP2-01. GiveGigs profile response with unsupported stored project URL converts to null while skill remains verified", async () => {
      const workerWithBadUrl = {
        user_id: "usr_bad_url_worker",
        username: "clara_dev",
        full_name: "Clara Developer",
        headline: "Cloud Architect",
        bio: "Specializing in distributed storage",
        is_public: true,
        givegigs_opt_in: true,
      };

      const mockDb = createMockAdminClient({
        profiles: [workerWithBadUrl],
        skills: [
          {
            id: "skill_clara_1",
            user_id: "usr_bad_url_worker",
            name: "Cloud Architecture",
            category: "Cloud Systems",
            score: 94,
            status: "verified",
            updated_at: "2026-11-01T00:00:00.000Z",
          },
        ],
        attempts: [
          {
            skill_id: "skill_clara_1",
            user_id: "usr_bad_url_worker",
            status: "passed",
            evaluation: {
              score: 94,
              final_verification_score: 94,
              project_proof: {
                project_title: "Cloud Migration Pipeline",
                project_description: "Automated container deployment cluster.",
                project_url: "https://untrusted-personal-blog.io/my-pipeline",
                evidence_type: "github_repo",
                submitted_at: "2026-11-01T00:00:00.000Z",
              },
              project_verification: {
                overall_project_score: 94,
              },
            },
            submitted_at: "2026-11-01T00:00:00.000Z",
            updated_at: "2026-11-01T00:00:00.000Z",
          },
        ],
        certificates: [
          {
            certificate_number: "SP-2026-CLARA-CLOUD",
            user_id: "usr_bad_url_worker",
            skill_id: "skill_clara_1",
            skill_name: "Cloud Architecture",
            category: "Cloud Systems",
            final_score: 94,
            mcq_score: 94,
            project_score: 94,
            project_title: "Cloud Migration Pipeline",
            project_description: "Automated container deployment cluster.",
            project_url: "https://untrusted-personal-blog.io/my-pipeline",
            evidence_type: "github_repo",
            issue_date: "2026-11-01T00:00:00.000Z",
            is_valid: true,
          },
        ],
      });

      const profileResult = await getGiveGigsWorkerProfile("clara_dev", mockDb);
      assert.strictEqual(profileResult.success, true);
      assert.ok(profileResult.worker);
      assert.strictEqual(profileResult.worker.verifiedSkills.length, 1);
      const skill = profileResult.worker.verifiedSkills[0];
      assert.strictEqual(skill.verificationStatus, "verified");
      assert.strictEqual(skill.projectUrl, null, "Unsupported URL must be converted to null");
      assert.strictEqual(skill.certificateNumber, "SP-2026-CLARA-CLOUD");
      assert.strictEqual(skill.finalScore, 94);
    });

    it("STEP2-02. GiveGigs certificate response with unsupported stored project URL converts to null while certificate remains valid", async () => {
      const workerWithBadUrl = {
        user_id: "usr_cert_bad_url",
        username: "david_dev",
        full_name: "David Developer",
        is_public: true,
        givegigs_opt_in: true,
      };

      const mockDb = createMockAdminClient({
        profiles: [workerWithBadUrl],
        certificates: [
          {
            certificate_number: "SP-2026-DAVID-K8S",
            user_id: "usr_cert_bad_url",
            skill_name: "Kubernetes Orchestration",
            category: "DevOps & SRE",
            final_score: 91,
            mcq_score: 90,
            project_score: 92,
            project_title: "K8s Mesh Controller",
            project_description: "Custom operator for ingress synchronization.",
            project_url: "https://suspicious-domain.xyz/repo",
            evidence_type: "github_repo",
            issue_date: "2026-10-15T00:00:00.000Z",
            is_valid: true,
          },
        ],
      });

      const certResult = await getGiveGigsCertificate("SP-2026-DAVID-K8S", mockDb);
      assert.strictEqual(certResult.success, true);
      assert.ok(certResult.certificate);
      assert.strictEqual(certResult.certificate.status, "valid");
      assert.strictEqual(certResult.certificate.certificateNumber, "SP-2026-DAVID-K8S");
      assert.strictEqual(certResult.certificate.recipientName, "David Developer");
      assert.strictEqual(certResult.certificate.projectUrl, null, "Unsupported URL must be null");
      assert.strictEqual(certResult.certificate.finalScore, 91);
    });

    it("STEP2-03. No unsupported URLs leak through title, description, or alternate response fields in DTOs", async () => {
      const workerWithLeaks = {
        user_id: "usr_leak_test",
        username: "elena_dev",
        full_name: "Elena Developer",
        headline: "Senior SRE",
        bio: "Bio text",
        is_public: true,
        givegigs_opt_in: true,
      };

      const mockDb = createMockAdminClient({
        profiles: [workerWithLeaks],
        skills: [
          {
            id: "skill_leak_1",
            user_id: "usr_leak_test",
            name: "Systems Engineering",
            category: "Infrastructure",
            score: 88,
            status: "verified",
            updated_at: "2026-11-10T00:00:00.000Z",
          },
        ],
        attempts: [
          {
            skill_id: "skill_leak_1",
            user_id: "usr_leak_test",
            status: "passed",
            evaluation: {
              score: 88,
              final_verification_score: 88,
              project_proof: {
                project_title: "Project http://leak-title.evil.com/payload in title",
                project_description: "Engineered tool. View https://malicious-redirect.com/target in desc.",
                project_url: "https://malicious-redirect.com/target",
                evidence_type: "github_repo",
                submitted_at: "2026-11-10T00:00:00.000Z",
              },
              project_verification: { overall_project_score: 88 },
            },
            submitted_at: "2026-11-10T00:00:00.000Z",
            updated_at: "2026-11-10T00:00:00.000Z",
          },
        ],
        certificates: [
          {
            certificate_number: "SP-2026-ELENA-SYS",
            user_id: "usr_leak_test",
            skill_id: "skill_leak_1",
            skill_name: "Systems Engineering",
            category: "Infrastructure",
            final_score: 88,
            mcq_score: 88,
            project_score: 88,
            project_title: "Project http://leak-title.evil.com/payload in title",
            project_description: "Engineered tool. View https://malicious-redirect.com/target in desc.",
            project_url: "https://malicious-redirect.com/target",
            evidence_type: "github_repo",
            issue_date: "2026-11-10T00:00:00.000Z",
            is_valid: true,
          },
        ],
      });

      const profileRes = await getGiveGigsWorkerProfile("elena_dev", mockDb);
      assert.strictEqual(profileRes.success, true);
      const profileJson = JSON.stringify(profileRes.worker);
      assert.strictEqual(profileJson.includes("leak-title.evil.com"), false);
      assert.strictEqual(profileJson.includes("malicious-redirect.com"), false);
      assert.strictEqual(profileJson.includes("[external link omitted]"), true);

      const certRes = await getGiveGigsCertificate("SP-2026-ELENA-SYS", mockDb);
      assert.strictEqual(certRes.success, true);
      const certJson = JSON.stringify(certRes.certificate);
      assert.strictEqual(certJson.includes("leak-title.evil.com"), false);
      assert.strictEqual(certJson.includes("malicious-redirect.com"), false);
      assert.strictEqual(certJson.includes("[external link omitted]"), true);
    });

    it("STEP2-04. Existing API response contract compatibility (GiveGigsProfileResponse and GiveGigsCertificateResponse schemas)", async () => {
      const mockDb = createMockAdminClient({
        profiles: [mockPublicConsentingWorker],
        skills: mockSkills,
        attempts: mockAttempts,
        certificates: mockCerts,
      });

      // 1. Profile response contract
      const profileResult = await getGiveGigsWorkerProfile("alice_dev", mockDb);
      assert.strictEqual(profileResult.success, true);
      assert.strictEqual(typeof profileResult.worker, "object");
      const worker = profileResult.worker!;
      assert.strictEqual(typeof worker.username, "string");
      assert.strictEqual(typeof worker.fullName, "string");
      assert.strictEqual(typeof worker.headline, "string");
      assert.strictEqual(typeof worker.bio, "string");
      assert.ok(Array.isArray(worker.verifiedSkills));

      const firstSkill = worker.verifiedSkills[0];
      assert.strictEqual(typeof firstSkill.name, "string");
      assert.strictEqual(typeof firstSkill.category, "string");
      assert.strictEqual(firstSkill.verificationStatus, "verified");
      assert.strictEqual(typeof firstSkill.finalScore, "number");
      assert.strictEqual(typeof firstSkill.mcqScore, "number");
      assert.strictEqual(typeof firstSkill.projectScore, "number");
      assert.strictEqual(typeof firstSkill.projectTitle, "string");
      assert.strictEqual(typeof firstSkill.projectDescription, "string");
      assert.ok(firstSkill.projectUrl === null || typeof firstSkill.projectUrl === "string");
      assert.strictEqual(typeof firstSkill.evidenceType, "string");
      assert.strictEqual(typeof firstSkill.verifiedAt, "string");
      assert.ok(firstSkill.certificateNumber === null || typeof firstSkill.certificateNumber === "string");

      // 2. Certificate response contract
      const certResult = await getGiveGigsCertificate("SP-2026-RUST1234", mockDb);
      assert.strictEqual(certResult.success, true);
      assert.strictEqual(typeof certResult.certificate, "object");
      const cert = certResult.certificate!;
      assert.strictEqual(typeof cert.certificateNumber, "string");
      assert.strictEqual(typeof cert.recipientName, "string");
      assert.strictEqual(typeof cert.skillName, "string");
      assert.strictEqual(typeof cert.category, "string");
      assert.strictEqual(typeof cert.finalScore, "number");
      assert.strictEqual(typeof cert.mcqScore, "number");
      assert.strictEqual(typeof cert.projectScore, "number");
      assert.ok(cert.projectTitle === null || typeof cert.projectTitle === "string");
      assert.ok(cert.projectDescription === null || typeof cert.projectDescription === "string");
      assert.ok(cert.projectUrl === null || typeof cert.projectUrl === "string");
      assert.ok(cert.evidenceType === null || typeof cert.evidenceType === "string");
      assert.strictEqual(typeof cert.issueDate, "string");
      assert.strictEqual(cert.status, "valid");
    });

    it("STEP2-05. Safe external link attributes (rel=\"noopener noreferrer nofollow\") enforced across UI components", () => {
      const publicProfileSource = fs.readFileSync(
        path.join(process.cwd(), "components", "proof", "public-proof-profile-client.tsx"),
        "utf8"
      );
      assert.ok(
        publicProfileSource.includes('rel="noopener noreferrer nofollow"'),
        "public-proof-profile-client.tsx must use rel=\"noopener noreferrer nofollow\" for external evidence links"
      );

      const publicCertSource = fs.readFileSync(
        path.join(process.cwd(), "components", "certificates", "public-certificate-viewer.tsx"),
        "utf8"
      );
      assert.ok(
        publicCertSource.includes('rel="noopener noreferrer nofollow"'),
        "public-certificate-viewer.tsx must use rel=\"noopener noreferrer nofollow\" for external evidence links"
      );

      const certModalSource = fs.readFileSync(
        path.join(process.cwd(), "components", "certificates", "certificate-details-modal.tsx"),
        "utf8"
      );
      assert.ok(
        certModalSource.includes('rel="noopener noreferrer nofollow"'),
        "certificate-details-modal.tsx must use rel=\"noopener noreferrer nofollow\" for project links"
      );

      const proofDetailsSource = fs.readFileSync(
        path.join(process.cwd(), "components", "proof", "proof-details.tsx"),
        "utf8"
      );
      assert.ok(
        proofDetailsSource.includes('rel="noopener noreferrer nofollow"'),
        "proof-details.tsx must use rel=\"noopener noreferrer nofollow\" for project links"
      );
    });

    it("STEP2-06. Partner documentation contains required Evidence Threat Model & Limitations section across both docs", () => {
      const apiDoc = fs.readFileSync(path.join(process.cwd(), "docs", "givegigs-partner-api.md"), "utf8");
      const handoffDoc = fs.readFileSync(path.join(process.cwd(), "docs", "givegigs-partner-handoff.md"), "utf8");

      for (const [name, doc] of [["givegigs-partner-api.md", apiDoc], ["givegigs-partner-handoff.md", handoffDoc]]) {
        assert.ok(
          doc.includes("Evidence Threat Model & Limitations"),
          `${name} must include section 'Evidence Threat Model & Limitations'`
        );
        assert.ok(
          doc.includes("Filtering, Not Certification"),
          `${name} must document item 1: Filtering, Not Certification`
        );
        assert.ok(
          doc.includes("Authorship & Ownership Non-Proof"),
          `${name} must document item 2: Authorship & Ownership Non-Proof`
        );
        assert.ok(
          doc.includes("No Remote Crawling or Execution"),
          `${name} must document item 3: No Remote Crawling or Execution`
        );
        assert.ok(
          doc.includes("External Redirect Limitations"),
          `${name} must document item 4: External Redirect Limitations`
        );
        assert.ok(
          doc.includes("Omission Resilience"),
          `${name} must document item 5: Omission Resilience`
        );
        assert.ok(
          doc.includes("No Alternative Link Channels"),
          `${name} must document item 6: No Alternative Link Channels`
        );
        assert.ok(
          doc.includes('rel="noopener noreferrer nofollow"'),
          `${name} must document item 7: Safe External Link Handling with rel="noopener noreferrer nofollow"`
        );
        assert.ok(
          doc.includes("skiillproof.com"),
          `${name} must document item 8: Official domain skiillproof.com`
        );
      }
    });
  });
});
