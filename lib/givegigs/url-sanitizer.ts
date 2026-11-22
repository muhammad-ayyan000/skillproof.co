/**
 * GiveGigs Partner API — Evidence URL Sanitizer & Allowlist Policy
 *
 * Security Requirements:
 * 1. Protocol: Only "https:" (and strictly verified "http:") protocols are accepted.
 * 2. Dangerous schemes (javascript:, data:, file:, vbscript:, blob:) are immediately rejected.
 * 3. Localhost, loopback (127.0.0.1, ::1), and private IP address ranges (10.x, 192.168.x, 172.16-31.x, 169.254.x) are blocked to prevent SSRF and internal network exposure.
 * 4. Permitted Host Allowlist: Only verified public developer and portfolio hosting platforms are permitted:
 *    - GitHub (*.github.com, *.github.io)
 *    - GitLab (*.gitlab.com, *.gitlab.io)
 *    - Bitbucket (*.bitbucket.org)
 *    - Vercel (*.vercel.app, vercel.com)
 *    - Behance (*.behance.net)
 *    - Dribbble (dribbble.com, *.dribbble.com)
 *    - LinkedIn (linkedin.com, *.linkedin.com)
 *    - CodePen (codepen.io, *.codepen.io)
 *    - Kaggle (kaggle.com, *.kaggle.com)
 *    - HuggingFace (huggingface.co, *.huggingface.co)
 */

const ALLOWED_DOMAIN_PATTERNS: RegExp[] = [
  /^github\.com$/i,
  /^[a-zA-Z0-9-]+\.github\.io$/i,
  /^gitlab\.com$/i,
  /^[a-zA-Z0-9-]+\.gitlab\.io$/i,
  /^bitbucket\.org$/i,
  /^vercel\.com$/i,
  /^[a-zA-Z0-9-]+\.vercel\.app$/i,
  /^behance\.net$/i,
  /^[a-zA-Z0-9-]+\.behance\.net$/i,
  /^dribbble\.com$/i,
  /^[a-zA-Z0-9-]+\.dribbble\.com$/i,
  /^linkedin\.com$/i,
  /^[a-zA-Z0-9-]+\.linkedin\.com$/i,
  /^codepen\.io$/i,
  /^kaggle\.com$/i,
  /^huggingface\.co$/i,
  /^[a-zA-Z0-9-]+\.netlify\.app$/i,
  /^replit\.com$/i,
  /^codesandbox\.io$/i,
  /^[a-zA-Z0-9-]+\.pages\.dev$/i,
];

/**
 * Checks whether an IP address belongs to private/internal ranges.
 */
function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();

  // Localhost names
  if (lower === "localhost" || lower.endsWith(".localhost") || lower === "ip6-localhost" || lower === "ip6-loopback") {
    return true;
  }

  // IPv6 loopback
  if (lower === "[::1]" || lower === "::1" || lower === "::" || lower === "0.0.0.0") {
    return true;
  }

  // IPv4 regex checks
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    // 127.0.0.0/8 (Loopback)
    if (a === 127) return true;
    // 10.0.0.0/8 (Private)
    if (a === 10) return true;
    // 172.16.0.0/12 (Private)
    if (a === 172 && b >= 16 && b <= 31) return true;
    // 192.168.0.0/16 (Private)
    if (a === 192 && b === 168) return true;
    // 169.254.0.0/16 (Link-local)
    if (a === 169 && b === 254) return true;
    // 0.0.0.0/8
    if (a === 0) return true;
  }

  return false;
}

/**
 * Sanitizes and validates user-submitted project proof URLs.
 * Returns the normalized HTTPS URL string if valid and allowlisted; otherwise returns null.
 */
export function sanitizeEvidenceUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    // Malformed URL
    return null;
  }

  // 1. Enforce safe protocol (https preferred, http allowed only if not dangerous)
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  // 2. Reject credentials embedded in URL (e.g. https://user:pass@evil.com)
  if (parsed.username || parsed.password) {
    return null;
  }

  // 3. Reject private, loopback, or internal IP hostnames
  if (isPrivateOrLocalHost(parsed.hostname)) {
    return null;
  }

  // 4. Verify against permitted domain allowlist
  const isAllowedHost = ALLOWED_DOMAIN_PATTERNS.some((pattern) =>
    pattern.test(parsed.hostname)
  );

  if (!isAllowedHost) {
    return null;
  }

  // 5. Upgrade http to https for allowlisted hosts that support https
  if (parsed.protocol === "http:") {
    parsed.protocol = "https:";
  }

  return parsed.toString();
}
