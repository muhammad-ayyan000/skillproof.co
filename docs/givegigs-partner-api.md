# SkillProof × GiveGigs Partner API Specification

**Version:** 1.0.0  
**Authentication Scheme:** Header-based (`X-GiveGigs-API-Key`)  
**Base URL:** `/api/partners/givegigs`  
**Rate Limit:** 100 requests per fixed UTC-minute window per partner API key

---

## 1. Overview & Security Principles

The SkillProof × GiveGigs Partner API enables GiveGigs to verify worker technical credentials, verified skills, assessment results, and issued certificates in real time.

### Security Guarantees
- **Strict Read-Only:** GiveGigs has zero write or mutation privileges across all SkillProof tables.
- **Worker Consent Gate:** Worker credentials and certificates are returned **only** when BOTH conditions are met:
  1. `profiles.is_public = true` (Worker profile is set to public).
  2. `profiles.givegigs_opt_in = true` (Worker has provided explicit consent to share data with GiveGigs).
- **Uniform Non-Disclosing Responses:** Inaccessible, unconsented, private, or non-existent profiles/certificates return identical `404 Not Found` responses to prevent privacy enumeration.
- **Data Minimization:** Response payloads strictly exclude PII (emails), internal user IDs (`user_id`, UUIDs), raw assessment answers, grading manifests, AI prompts, and OAuth tokens.
- **Evidence URL Sanitization:** All project proof links are validated against an allowlist of permitted engineering repository and portfolio hosts (`github.com`, `gitlab.com`, `bitbucket.org`, `vercel.app`, etc.). Unsafe or malformed URLs are purged.
- **Cache Policy:** Every endpoint emits `Cache-Control: no-store, no-cache, must-revalidate` to ensure consent revocations take effect immediately.

---

## 2. Authentication Contract

Every request must include the partner API key in the custom request header:

```http
X-GiveGigs-API-Key: gg_live_7a8b9c0d1e2f...
```

### Authentication Rules
- Keys are transmitted in plaintext via TLS (`https://`) and immediately hashed using SHA-256 upon arrival.
- Plaintext keys are never stored in the database or logged in application telemetry.
- Requests with missing, malformed, expired, or revoked keys receive a uniform `401 Unauthorized` response.

---

## 3. Endpoints

### 3.1 Get Worker Profile and Verified Skills

Retrieves the public, consented profile and verified skills for a given SkillProof username.

- **Method:** `GET`
- **Path:** `/api/partners/givegigs/profiles/[username]`
- **Headers:** `X-GiveGigs-API-Key: <key>`

#### Example Request
```http
GET /api/partners/givegigs/profiles/alexdev HTTP/1.1
Host: api.skillproof.com
X-GiveGigs-API-Key: gg_live_abc123...
```

#### Example 200 OK Response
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

---

### 3.2 Verify Certificate

Validates the authenticity and credential details of an issued certificate.

- **Method:** `GET`
- **Path:** `/api/partners/givegigs/certificates/[certificateNumber]`
- **Headers:** `X-GiveGigs-API-Key: <key>`

#### Example Request
```http
GET /api/partners/givegigs/certificates/SP-2026-A7F39C21 HTTP/1.1
Host: api.skillproof.com
X-GiveGigs-API-Key: gg_live_abc123...
```

#### Example 200 OK Response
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

## 4. Error Responses

All error responses use standard HTTP status codes and uniform JSON payloads:

### 400 Bad Request
Occurs when an input parameter (username, certificateNumber) is malformed or invalid.
```json
{
  "error": "Bad Request",
  "message": "Invalid username parameter."
}
```

### 401 Unauthorized
Occurs when the `X-GiveGigs-API-Key` header is missing, malformed, invalid, expired, or revoked.
```json
{
  "error": "Unauthorized",
  "message": "Invalid or missing API key."
}
```

### 404 Not Found
Returned when the requested profile or certificate is non-existent, private, revoked, or when the worker has not consented to GiveGigs sharing.

**Profile Endpoint (`/profiles/[username]`):**
```json
{
  "error": "Not Found",
  "message": "Worker profile not found or unavailable."
}
```

**Certificate Endpoint (`/certificates/[certificateNumber]`):**
```json
{
  "error": "Not Found",
  "message": "Certificate not found or unavailable."
}
```

### 429 Too Many Requests
Returned when the rate limit (100 requests per fixed UTC-minute window) is exceeded. Includes a standard `Retry-After` header indicating seconds until the window resets at the next UTC minute boundary (`:00`).
```json
{
  "error": "Too Many Requests",
  "message": "Rate limit exceeded. Maximum 100 requests per fixed UTC-minute window."
}
```

### 500 Internal Server Error
Returned when an unexpected internal failure or database error occurs.

**Profile Endpoint (`/profiles/[username]`):**
```json
{
  "error": "Internal Server Error",
  "message": "An unexpected error occurred while retrieving worker profile."
}
```

**Certificate Endpoint (`/certificates/[certificateNumber]`):**
```json
{
  "error": "Internal Server Error",
  "message": "An unexpected error occurred while retrieving certificate."
}
```

### 503 Service Unavailable
Returned in production when the distributed rate-limiting service (Upstash Redis) is unavailable, unconfigured, or experiences a network failure/timeout. SkillProof enforces a strict **fail-closed** policy in production, rejecting requests with HTTP 503 rather than permitting unrated traffic.
```json
{
  "error": "Service Unavailable",
  "message": "Rate limiting service is temporarily unavailable."
}
```

---

## 5. Rate Limiting Headers & Window Behavior

Rate limiting operates on **fixed UTC-minute windows** (`Math.floor(Date.now() / 1000 / 60)`). The request counter resets at every UTC minute boundary (`:00` seconds), not on a rolling 60-second window from the first request.

Every API response returns standard rate-limiting metadata:

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 98
X-RateLimit-Reset: 42
```

- `X-RateLimit-Limit`: Maximum requests permitted per 1-minute window (100).
- `X-RateLimit-Remaining`: Remaining request quota in the active UTC-minute window.
- `X-RateLimit-Reset`: Number of seconds remaining until the next UTC minute boundary (`:00`).

When a client is throttled, HTTP 429 includes:
```http
Retry-After: 42
```

---

## 6. Evidence Threat Model & Limitations

When consuming worker evidence records and project proof URLs through the Partner API, GiveGigs should integrate with a clear understanding of SkillProof's evidence threat model and operational limitations:

1. **Filtering, Not Certification:** URL allowlisting (`github.com`, `gist.github.com`, `gitlab.com`, `bitbucket.org`, `vercel.app`, `netlify.app`, etc.) is purely a syntactic and domain-level filtering mechanism, not a guarantee, certification, or endorsement of website safety, software quality, or security posture.
2. **Authorship & Ownership Non-Proof:** An allowlisted URL (such as a GitHub repository or a deployed Vercel or Netlify application) does not in itself cryptographically or legally prove worker ownership, authorship, or code provenance.
3. **No Remote Crawling or Execution:** SkillProof performs static schema, domain, parameter, and path validation. SkillProof does not fetch, crawl, render, execute, or inspect external remote web pages or code repositories.
4. **External Redirect Limitations:** Static URL validation inspects submitted URLs and blocks known redirect patterns/parameters; however, static checks cannot guarantee that an external third-party server will not subsequently redirect visitors elsewhere at runtime.
5. **Omission Resilience:** If a previously stored project URL is unsupported, non-allowlisted, or malformed, it is omitted (`projectUrl: null`) in the API response. The worker's verified skills and issued certificates remain valid and available.
6. **No Alternative Link Channels:** Project titles and project descriptions cannot be used as alternative channels for submitting external evidence links. Titles containing URLs are rejected at submission, and embedded links in text fields are redacted with `[external link omitted]`.
7. **Safe External Link Handling by GiveGigs:** GiveGigs must treat all external evidence links as untrusted third-party content. GiveGigs frontends and applications must use safe link attributes—specifically `rel="noopener noreferrer nofollow"` and `target="_blank"`—when displaying project links to users.
8. **Brand & Official Domain Clarity:** The official brand name is **SkillProof**; its official production domain is strictly **`https://skiillproof.com`** (spelled with three consecutive "i" characters).
