# SkillProof × GiveGigs — Partner Integration Handoff

**Version:** 1.0.0
**Status:** Ready for Partner Review
**Last Verified:** November 23, 2026

**Partner Onboarding Status:**
- Partner API Key Provisioning: **PENDING**
- Demo Profile Access: **PENDING**
- Active Partner Access: **NONE (All temporary test keys revoked)**

---

## 1. Integration Overview & System Responsibilities

The SkillProof × GiveGigs integration provides GiveGigs with direct, programmatic read access to verify technical credentials, verified skills, and issued certificates of workers who have explicitly consented to share their SkillProof records.

### Separation of Responsibilities

- **SkillProof owns:** Technical skill assessments, project evidence validation, certificate issuance, and API-key-based partner authentication.
- **GiveGigs owns:** Worker marketplace profiles, client project briefs, job matching, contracts, payments, and messaging.

---

## 2. Security Boundaries & Privacy Policy

- **Strict Read-Only Access:** GiveGigs has read-only access to worker profile, skill, and certificate data. No partner-facing endpoint permits mutation of these records. Internal API-key usage telemetry, such as `last_used_at`, may be updated by SkillProof.
- **Intentionally Shared Profile Data:** The worker's username, full name, headline, and bio are intentionally shared **only** when both required worker consent settings are enabled.
- **Strictly Excluded Private Data:** Payloads exclude email addresses, passwords, account credentials, internal account identifiers (`user_id`, UUIDs), payment data, raw assessment question banks, candidate answers, grading rubrics, and internal AI evaluation prompts.
- **Sanitized Project Evidence:** Project evidence URLs are validated against an allowlist of software engineering repositories and portfolio platforms (`github.com`, `gitlab.com`, `bitbucket.org`, `vercel.app`, etc.). Unsafe or malformed URLs are purged.
- **Real-Time Revocation & Cache Policy:** API responses use `Cache-Control: no-store, no-cache, must-revalidate` to prevent cached responses from continuing to expose data after consent changes or certificate invalidation.

---

## 3. Worker Consent & Visibility Requirements

To protect worker privacy and prevent user enumeration, worker records are accessible **only** when BOTH conditions are satisfied:

1. `profiles.is_public = true` (Worker profile is set to public).
2. `profiles.givegigs_opt_in = true` (Worker has explicitly opted in to share credentials with GiveGigs).

> **Uniform Non-Disclosing Privacy Policy:** If a profile does not exist, is private, or has not opted in, the API returns a uniform `404 Not Found` response. Unavailable or invalid certificate lookups also return a non-disclosing `404 Not Found` response.

---

## 4. Authentication Contract

All requests require the partner API key provided in the custom header `X-GiveGigs-API-Key`.

```http
X-GiveGigs-API-Key: gg_live_EXAMPLE_PARTNER_KEY
```

*Note: `gg_live_EXAMPLE_PARTNER_KEY` is an illustrative placeholder only, not a real or usable API credential.*

- Keys must be transmitted over HTTPS.
- The supplied API key is SHA-256 hashed server-side for authentication. Only its hash is stored in the partner API key database.
- Requests with missing, malformed, expired, or revoked keys receive `401 Unauthorized`.

---

## 5. API Endpoints

**Production Base URL:**

`https://skiillproof.com/api/partners/givegigs`

### 5.1 Get Worker Profile and Verified Skills

Retrieves verified skills and public profile details for an opted-in worker.

- **Method:** `GET`
- **Path:** `/api/partners/givegigs/profiles/{username}`
- **Production Endpoint Template:**

  `https://skiillproof.com/api/partners/givegigs/profiles/{username}`

- **Example Request:**

```http
GET /api/partners/givegigs/profiles/alexdev HTTP/1.1
Host: skiillproof.com
X-GiveGigs-API-Key: gg_live_EXAMPLE_PARTNER_KEY
```

#### Example 200 OK Response

*Illustrative Sample Data Only*

The name "Alex Developer" and all associated skills, project links, and scores below represent illustrative sample data only, not a live worker record.

```json
{
  "success": true,
  "worker": {
    "username": "alexdev",
    "fullName": "Alex Developer",
    "headline": "Senior Full-Stack Engineer",
    "bio": "Building robust web apps and serverless backend systems.",
    "verifiedSkills": [
      {
        "name": "TypeScript Architecture",
        "category": "Frontend & Backend Systems",
        "verificationStatus": "verified",
        "finalScore": 92,
        "mcqScore": 90,
        "projectScore": 95,
        "projectTitle": "SkillProof Audit Engine",
        "projectDescription": "Engineered deterministic evidence resolution pipeline in TypeScript.",
        "projectUrl": "https://github.com/alexdev/skillproof-audit",
        "evidenceType": "github_repo",
        "verifiedAt": "2026-09-15T10:00:00.000Z",
        "certificateNumber": "SP-2026-A7F39C21"
      }
    ]
  }
}
```

### 5.2 Verify Certificate

Validates the authenticity, status, and scores of an issued certificate.

- **Method:** `GET`
- **Path:** `/api/partners/givegigs/certificates/{certificateNumber}`
- **Production Endpoint Template:**

  `https://skiillproof.com/api/partners/givegigs/certificates/{certificateNumber}`

- **Example Request:**

```http
GET /api/partners/givegigs/certificates/SP-2026-A7F39C21 HTTP/1.1
Host: skiillproof.com
X-GiveGigs-API-Key: gg_live_EXAMPLE_PARTNER_KEY
```

#### Example 200 OK Response

*Illustrative Sample Data Only*

Certificate `SP-2026-A7F39C21` and recipient data below represent illustrative sample data only, not an active issued certificate.

```json
{
  "success": true,
  "certificate": {
    "certificateNumber": "SP-2026-A7F39C21",
    "recipientName": "Alex Developer",
    "skillName": "TypeScript Architecture",
    "category": "Frontend & Backend Systems",
    "finalScore": 92,
    "mcqScore": 90,
    "projectScore": 95,
    "projectTitle": "SkillProof Audit Engine",
    "projectDescription": "Engineered deterministic evidence resolution pipeline in TypeScript.",
    "projectUrl": "https://github.com/alexdev/skillproof-audit",
    "evidenceType": "github_repo",
    "issueDate": "2026-09-15T10:00:00.000Z",
    "status": "valid"
  }
}
```

---

## 6. Rate Limiting Architecture & Verification

- **Contract:** **100 requests per fixed UTC-minute window** per partner key.
- **Window Mechanism:** Quota is tracked using atomic Redis Lua scripts (`INCR` + conditional `EXPIRE` on creation) tied to fixed UTC-minute boundaries (`:00` seconds). Counters reset at the start of each UTC minute, not on a sliding 60-second window.

### Response Rate Limiting Headers

Authenticated requests processed by the rate limiter include standard rate-limit headers.

**Illustrative Header Example:**

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 98
X-RateLimit-Reset: 42
```

- `X-RateLimit-Limit`: Maximum requests allowed in the active UTC-minute window (100).
- `X-RateLimit-Remaining`: Remaining request allowance in the active UTC-minute window.
- `X-RateLimit-Reset`: Number of seconds remaining until the next UTC minute boundary (`:00`).

When throttled (HTTP 429), the response includes:

```http
Retry-After: 42
```

---

## 7. HTTP Error Responses

| Status | Code | Message / Payload | Description |
|---|---|---|---|
| **400** | Bad Request | `{"error":"Bad Request","message":"Invalid username parameter."}` or `{"error":"Bad Request","message":"Invalid certificate number parameter."}` | Missing, blank, or malformed URL parameter. |
| **401** | Unauthorized | `{"error":"Unauthorized","message":"Invalid or missing API key."}` | Header missing, invalid, expired, or revoked. |
| **404** | Not Found | `{"error":"Not Found","message":"Worker profile not found or unavailable."}` or `{"error":"Not Found","message":"Certificate not found or unavailable."}` | Entity not found, profile private, worker not opted in, or certificate unavailable. |
| **429** | Too Many Requests | `{"error":"Too Many Requests","message":"Rate limit exceeded. Maximum 100 requests per fixed UTC-minute window."}` | Exceeded 100 requests in the active UTC-minute window. |
| **500** | Internal Server Error | `{"error":"Internal Server Error","message":"An unexpected error occurred while retrieving worker profile."}` or the corresponding certificate retrieval message. | Unexpected backend server or database failure. |
| **503** | Service Unavailable | `{"error":"Service Unavailable","message":"Rate limiting service is temporarily unavailable."}` | Distributed rate-limiting infrastructure failure. Production enforces strict **fail-closed** behavior. |

---

## 8. Verification Results & Security Audit Status (November 23, 2026)

### Confirmed Live Production Verification — PASS

The following endpoints and behaviors have been verified against the production deployment at `https://skiillproof.com`:

1. **API Authentication:** Valid partner key authentication verified (HTTP 200).
2. **Worker Profile Endpoint:** Verified live retrieval of public, opted-in profiles (HTTP 200).
3. **Certificate Endpoint:** Verified live certificate lookup for valid, opted-in credentials (HTTP 200).
4. **Invalid API Key Handling:** Invalid API key returned HTTP 401 during live testing.
5. **Invalid Certificate Handling:** An invalid certificate lookup returned generic, non-disclosing HTTP 404 during live testing.
6. **GiveGigs Opt-in Gate:** Setting `givegigs_opt_in = false` immediately returned HTTP 404.
7. **Public Profile Gate:** Setting `is_public = false` immediately returned HTTP 404.
8. **Cache-Control Headers:** `no-store, no-cache, must-revalidate` were observed on tested endpoint responses.
9. **Rate Limit Headers:** Standard `X-RateLimit-*` headers were confirmed on live responses.
10. **Production Rate-Limit Enforcement (Live Verification):**
    - **101 concurrent requests** were executed against production within a single fixed UTC-minute window.
    - Exactly **100 requests** returned HTTP 404 (consent gate active).
    - Exactly **1 of the 101 concurrent requests** returned **HTTP 429 Too Many Requests**.
    - Zero dropped, malformed, or 5xx responses occurred.
    - Total batch execution time: **4.528 seconds**.

### Source-Code Audit Verification — PASS

1. **Redis Failure Protection:** Audited in `lib/givegigs/rate-limit.ts:83–172`. If Upstash Redis is unconfigured, unreachable, times out, or returns HTTP/protocol errors in production, the limiter returns `serviceUnavailable: true`.
2. **503 Translation:** Both route handlers explicitly catch `serviceUnavailable` and emit HTTP 503 (`Rate limiting service is temporarily unavailable.`).
3. **No In-Memory Fallback in Production:** Explicit production isolation guards in `lib/givegigs/rate-limit.ts:175–185` prevent the in-memory fallback from executing when `NODE_ENV === "production"`.

### Explicit Disclosures & Testing Boundaries

- **Host Virtual Memory Constraint:** Automated tests for Redis failure (`RH-14`, `RH-14b`) exist in `tests/givegigs-partner-api.test.ts`, but local test runner execution was **not verified** during the pre-release run because the local host environment encountered an OS virtual memory commit limit (`VirtualAlloc failed`).
- **Actual Redis Outage Untested:** Live production Redis was not deliberately taken offline or degraded during testing.
- **Security Cleanup Completed:** All temporary test keys (V1, V2, V3, V4, V5) used during live validation have been revoked in the production database. The test profile has been reset to `is_public = true` and `givegigs_opt_in = false`. Currently, **zero partner keys are active**.

---

## 9. Integration Steps for GiveGigs Developers

1. **Configure Partner Key:** Store your assigned `X-GiveGigs-API-Key` securely in your secret manager or environment configuration (e.g. `GIVEGIGS_SKILLPROOF_API_KEY`).
2. **Include Request Header:** Ensure all HTTP client requests include the `X-GiveGigs-API-Key` header over HTTPS.
3. **Parse Verified Skills:** Map `worker.verifiedSkills` to display skill badges, score breakdowns (`mcqScore`, `projectScore`, `finalScore`), and verified project repository links on GiveGigs.
4. **Implement Throttling & Backoff:** When encountering HTTP 429, respect the `Retry-After` header before re-attempting requests.
5. **Handle 404 Gracefully:** Treat HTTP 404 as a standard response for non-opted-in workers, private profiles, unavailable profiles, or unavailable certificates.

---

## 10. Partner Onboarding Prerequisites

Before GiveGigs can initiate live integration traffic, the following administrative prerequisites must be completed:

- [ ] **Partner API Key Provisioning (Pending):** A permanent production API key must be generated and transmitted through secure credentials exchange.
- [ ] **Demo Profile Access (Pending):** A designated consented demo worker profile will be coordinated and provisioned after partner testing arrangements are agreed. Demo profile access is currently pending.
- [ ] **Operational Contact Alignment:** Establish engineering contact points for maintenance windows and rate-limit threshold adjustments.

---

## 11. Evidence Threat Model & Limitations

When consuming worker evidence records and project proof URLs through the Partner API, GiveGigs should integrate with a clear understanding of SkillProof's evidence threat model and operational limitations:

1. **Filtering, Not Certification:** URL allowlisting (`github.com`, `gist.github.com`, `gitlab.com`, `bitbucket.org`, `vercel.app`, `netlify.app`, etc.) is purely a syntactic and domain-level filtering mechanism, not a guarantee, certification, or endorsement of website safety, software quality, or security posture.
2. **Authorship & Ownership Non-Proof:** An allowlisted URL (such as a GitHub repository or a deployed Vercel or Netlify application) does not in itself cryptographically or legally prove worker ownership, authorship, or code provenance.
3. **No Remote Crawling or Execution:** SkillProof performs static schema, domain, parameter, and path validation. SkillProof does not fetch, crawl, render, execute, or inspect external remote web pages or code repositories.
4. **External Redirect Limitations:** Static URL validation inspects submitted URLs and blocks known redirect patterns and query parameters; however, static checks cannot guarantee that an external third-party server will not subsequently redirect visitors elsewhere at runtime.
5. **Omission Resilience:** If a previously stored project URL is unsupported, non-allowlisted, or malformed, it is omitted (`projectUrl: null`) in the API response. The worker's verified skills and issued certificates remain valid and available.
6. **No Alternative Link Channels:** Project titles and project descriptions cannot be used as alternative channels for submitting external evidence links. Titles containing URLs are rejected at submission, and embedded links in text fields are redacted with `[external link omitted]`.
7. **Safe External Link Handling by GiveGigs:** GiveGigs must treat all external evidence links as untrusted third-party content. GiveGigs frontends and applications must use safe link attributes—specifically `rel="noopener noreferrer nofollow"` and `target="_blank"`—when displaying project links to users.
8. **Brand & Official Domain Clarity:** The official brand name is **SkillProof**; its official production domain is strictly **`https://skiillproof.com`** (spelled with three consecutive "i" characters).
