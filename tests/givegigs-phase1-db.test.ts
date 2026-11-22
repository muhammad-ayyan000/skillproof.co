import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";

describe("GiveGigs Phase 1 — Database Foundation Validation (Post-Audit)", () => {
  const migrationPath = path.join(process.cwd(), "supabase", "migration_givegigs_phase1.sql");
  const migrationContent = fs.readFileSync(migrationPath, "utf8");

  it("1. Migration file exists and is populated", () => {
    assert.ok(fs.existsSync(migrationPath), "Migration file must exist");
    assert.ok(migrationContent.length > 500, "Migration file must not be empty");
  });

  it("2. profiles.givegigs_opt_in column defaults to false for all users", () => {
    // Verifies column addition with NOT NULL DEFAULT false
    assert.ok(
      migrationContent.includes("givegigs_opt_in BOOLEAN NOT NULL DEFAULT false"),
      "givegigs_opt_in must be NOT NULL DEFAULT false"
    );
  });

  it("3. partner_api_keys table enforces SHA-256 64-hex character check constraint on digest format only", () => {
    assert.ok(
      migrationContent.includes("CREATE TABLE IF NOT EXISTS public.partner_api_keys"),
      "Must create partner_api_keys table"
    );
    // created_at must use TIMESTAMPTZ NOT NULL DEFAULT now() (not legacy timezone() form)
    assert.ok(
      migrationContent.includes("created_at TIMESTAMPTZ NOT NULL DEFAULT now()"),
      "created_at must use TIMESTAMPTZ NOT NULL DEFAULT now()"
    );
    assert.strictEqual(
      migrationContent.includes("TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())"),
      false,
      "created_at must NOT use legacy timezone('utc', now()) form"
    );
    // Verifies format check: length 64 and hexadecimal characters only
    assert.ok(
      migrationContent.includes("length(key_hash) = 64"),
      "Must enforce length 64 check constraint"
    );
    assert.ok(
      migrationContent.includes("key_hash ~ '^[a-fA-F0-9]{64}$'"),
      "Must enforce 64-character hexadecimal format constraint"
    );
    // Verifies documentation clearly states format-only validation
    assert.ok(
      migrationContent.includes("validates digest FORMAT only"),
      "Documentation must clarify that constraint validates format only, not proof of hashing"
    );
    assert.ok(
      migrationContent.includes("enforced by trusted server-side application logic"),
      "Documentation must clarify application layer responsibility for cryptographic hashing"
    );
  });

  it("4. partner_api_keys table has RLS enabled and access revoked from anon and authenticated", () => {
    assert.ok(
      migrationContent.includes("ALTER TABLE public.partner_api_keys ENABLE ROW LEVEL SECURITY"),
      "Must enable RLS on partner_api_keys"
    );
    assert.ok(
      migrationContent.includes("REVOKE ALL ON TABLE public.partner_api_keys FROM PUBLIC, anon, authenticated"),
      "Must revoke all permissions from public, anon, and authenticated"
    );
    assert.ok(
      migrationContent.includes("GRANT SELECT, INSERT, UPDATE ON TABLE public.partner_api_keys TO service_role"),
      "Must grant least-privilege permissions (SELECT, INSERT, UPDATE) strictly to service_role"
    );
  });

  it("5. Migration does NOT revoke anon SELECT from profiles (preserves existing proof-profile queries)", () => {
    // Crucial post-audit correction: must not break unauthenticated /proof/[username] queries
    assert.strictEqual(
      migrationContent.includes("REVOKE SELECT ON TABLE public.profiles FROM anon"),
      false,
      "Migration must NOT revoke anonymous SELECT from base profiles table"
    );
  });

  it("6. Migration does NOT replace or modify pre-existing public.public_profiles view", () => {
    // Pre-existing public_profiles view (security_invoker = true) must be preserved untouched
    assert.strictEqual(
      migrationContent.includes("CREATE OR REPLACE VIEW public.public_profiles"),
      false,
      "Migration must NOT replace or alter pre-existing public_profiles view"
    );
    assert.strictEqual(
      migrationContent.includes("DROP VIEW"),
      false,
      "Migration must NOT drop views"
    );
  });

  it("7. Required non-redundant indexes are created and redundant indexes omitted", () => {
    // Username lower index (retained with technical caveat)
    assert.ok(
      migrationContent.includes("CREATE INDEX IF NOT EXISTS idx_profiles_lower_username"),
      "Must create idx_profiles_lower_username index"
    );
    assert.ok(
      migrationContent.includes("ON public.profiles (LOWER(username))"),
      "Must index LOWER(username)"
    );

    // Redundant indexes must be omitted
    assert.strictEqual(
      migrationContent.includes("CREATE INDEX IF NOT EXISTS idx_profiles_givegigs_opt_in"),
      false,
      "Redundant idx_profiles_givegigs_opt_in index must be omitted"
    );
    assert.strictEqual(
      migrationContent.includes("CREATE INDEX IF NOT EXISTS idx_partner_api_keys_active"),
      false,
      "Redundant idx_partner_api_keys_active index must be omitted (key_hash already has UNIQUE B-tree index)"
    );
  });

  it("7b. Migration UP block is wrapped in explicit transaction boundaries (BEGIN ... COMMIT)", () => {
    const beginIndex = migrationContent.indexOf("\nBEGIN;\n");
    const alterIndex = migrationContent.indexOf("ALTER TABLE public.profiles");
    const notifyIndex = migrationContent.indexOf("NOTIFY pgrst, 'reload schema';");
    const commitIndex = migrationContent.indexOf("\nCOMMIT;\n");
    const rollbackIndex = migrationContent.indexOf("ROLLBACK SCRIPT");

    assert.ok(beginIndex !== -1, "Migration must contain BEGIN; statement");
    assert.ok(commitIndex !== -1, "Migration must contain COMMIT; statement");
    assert.ok(beginIndex < alterIndex, "BEGIN; must precede schema modifications");
    assert.ok(notifyIndex < commitIndex, "COMMIT; must follow schema cache reload notify");
    assert.ok(commitIndex < rollbackIndex, "COMMIT; must precede the rollback comment block");
  });

  it("8. Rollback removes ONLY objects introduced by this migration without altering pre-existing objects", () => {
    assert.ok(migrationContent.includes("ROLLBACK SCRIPT (DOWN MIGRATION)"), "Must include rollback documentation");
    assert.ok(migrationContent.includes("DROP TABLE IF EXISTS public.partner_api_keys"), "Must drop partner_api_keys");
    assert.ok(migrationContent.includes("DROP COLUMN IF EXISTS givegigs_opt_in"), "Must drop column givegigs_opt_in");

    // Rollback must NOT use CASCADE — should fail safely if dependent objects exist
    const rollbackSection = migrationContent.slice(migrationContent.indexOf("ROLLBACK SCRIPT"));
    assert.strictEqual(
      rollbackSection.includes("DROP TABLE IF EXISTS public.partner_api_keys CASCADE"),
      false,
      "Rollback must NOT use CASCADE on DROP TABLE — must fail safely if dependents exist"
    );

    // Rollback must include an explicit data-loss warning for the table drop
    assert.ok(
      rollbackSection.includes("WARNING") && rollbackSection.includes("PERMANENTLY"),
      "Rollback must include explicit data-loss warning before dropping partner_api_keys"
    );

    // Rollback must not touch public_profiles view or base profile grants
    assert.strictEqual(
      rollbackSection.includes("public_profiles"),
      false,
      "Rollback must NOT touch pre-existing public_profiles view"
    );
    assert.strictEqual(
      rollbackSection.includes("GRANT SELECT ON TABLE public.profiles"),
      false,
      "Rollback must NOT alter pre-existing base profiles grants"
    );
  });

  it("9. TypeScript database types in types/database.ts reflect schema additions", () => {
    const typesPath = path.join(process.cwd(), "types", "database.ts");
    const typesContent = fs.readFileSync(typesPath, "utf8");

    assert.ok(typesContent.includes("givegigs_opt_in: boolean;"), "types/database.ts must include givegigs_opt_in");
    assert.ok(typesContent.includes("partner_api_keys: {"), "types/database.ts must include partner_api_keys table");
    assert.ok(typesContent.includes("export type PartnerApiKeyRow"), "types/database.ts must export PartnerApiKeyRow");
  });
});
