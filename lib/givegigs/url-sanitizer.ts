/**
 * GiveGigs Partner API — Evidence URL Sanitizer & Allowlist Policy
 *
 * Security Requirements:
 * 1. Protocol: Only "https:" (and strictly verified "http:") protocols are accepted.
 * 2. Dangerous schemes (javascript:, data:, file:, vbscript:, blob:) are immediately rejected.
 * 3. Localhost, loopback (127.0.0.1, ::1), and private IP address ranges (10.x, 192.168.x, 172.16-31.x, 169.254.x) are blocked to prevent SSRF and internal network exposure.
 * 4. Permitted Host Allowlist: Only verified public developer and portfolio hosting platforms are permitted:
 *    - GitHub (github.com, gist.github.com, *.github.io [single subdomain])
 *    - GitLab (gitlab.com, *.gitlab.io [single subdomain])
 *    - Bitbucket (bitbucket.org)
 *    - Vercel (vercel.com, *.vercel.app [single subdomain])
 *    - Netlify (*.netlify.app [single subdomain])
 *    - Cloudflare Pages (*.pages.dev [single subdomain])
 *    - CodeSandbox (codesandbox.io)
 *    - Replit (replit.com)
 *    - Behance (behance.net, *.behance.net [single subdomain])
 *    - Dribbble (dribbble.com, *.dribbble.com [single subdomain])
 *    - LinkedIn (linkedin.com, *.linkedin.com [single subdomain])
 *    - CodePen (codepen.io)
 *    - Kaggle (kaggle.com)
 *    - HuggingFace (huggingface.co)
 *
 * IMPORTANT SECURITY NOTICE:
 * Static URL validation mitigates common malicious link patterns, deceptive hostnames, and redirect parameters,
 * but static analysis cannot detect remote HTTP 301/302 redirects issued by live servers on allowlisted platforms.
 * To prevent SSRF, SkillProof intentionally never fetches or crawls remote URLs server-side.
 * Downstream consumers MUST render external evidence links with `rel="noopener noreferrer nofollow"`.
 */

export const ALLOWED_DOMAIN_PATTERNS: RegExp[] = [
  /^github\.com$/i,
  /^gist\.github\.com$/i,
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

// Query parameter keys commonly used in open redirects
const SUSPICIOUS_REDIRECT_KEYS: RegExp =
  /^(?:redirect(?:_uri|_url)?|return_to|dest(?:ination)?|forward(?:_url)?|goto|next|target|url)$/i;

// Paths commonly used for bounce/redirect wrappers on apex platforms
const SUSPICIOUS_PATH_PATTERNS: RegExp[] = [
  /^\/(?:redir|redirect|out|forward|goto)(?:\/|$)/i,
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

  // 3. Reject punycode/IDN homograph hostnames (e.g. xn--...)
  const hostnameLower = parsed.hostname.toLowerCase();
  if (hostnameLower.includes("xn--")) {
    return null;
  }

  // 4. Reject deceptive hostnames with whitespace, control chars, consecutive dots, or leading/trailing hyphens/dots
  if (
    /[@\s\0-\x1f\x7f]/.test(parsed.hostname) ||
    parsed.hostname.includes("..") ||
    /^[.-]|[.-]$/.test(parsed.hostname)
  ) {
    return null;
  }

  // 5. Reject private, loopback, or internal IP hostnames
  if (isPrivateOrLocalHost(parsed.hostname)) {
    return null;
  }

  // 6. Reject known redirect parameters or values containing absolute/protocol-relative URLs
  let hasSuspiciousRedirectParam = false;
  parsed.searchParams.forEach((val, key) => {
    if (SUSPICIOUS_REDIRECT_KEYS.test(key)) {
      hasSuspiciousRedirectParam = true;
    }
    if (val && (val.startsWith("http://") || val.startsWith("https://") || val.startsWith("//"))) {
      hasSuspiciousRedirectParam = true;
    }
  });
  if (hasSuspiciousRedirectParam) {
    return null;
  }

  // 7. Reject bounce/redirect wrapper paths
  if (SUSPICIOUS_PATH_PATTERNS.some((p) => p.test(parsed.pathname))) {
    return null;
  }

  // 8. Verify against permitted domain allowlist
  const isAllowedHost = ALLOWED_DOMAIN_PATTERNS.some((pattern) =>
    pattern.test(parsed.hostname)
  );

  if (!isAllowedHost) {
    return null;
  }

  // 9. Upgrade http to https for allowlisted hosts that support https
  if (parsed.protocol === "http:") {
    parsed.protocol = "https:";
  }

  return parsed.toString();
}

/**
 * Sanitizes and neutralizes unsupported or unallowlisted URLs embedded within evidence text fields (titles, descriptions).
 *
 * Requirements:
 * - Scans text for URL patterns (http://, https://, www., or dangerous schemes).
 * - Validates each URL candidate against `sanitizeEvidenceUrl()`.
 * - If unsupported or unallowlisted, replaces with "[external link omitted]".
 * - Leaves allowlisted URLs and non-URL text completely unchanged.
 */
export function sanitizeEvidenceText(rawText: string | null | undefined): string {
  if (!rawText || typeof rawText !== "string") {
    return "";
  }

  // Matches URLs starting with http://, https://, www., or dangerous schemes
  const URL_REGEX = /\b(?:https?:\/\/|www\.|javascript:|data:|file:|vbscript:)[^\s<>"'{}|\\^`\[\]]+/gi;

  return rawText.replace(URL_REGEX, (match) => {
    let cleanUrl = match;
    let trailingPunct = "";

    // If ')' makes parens unbalanced, peel off trailing ')' as punctuation
    const openParens = (cleanUrl.match(/\(/g) || []).length;
    const closeParens = (cleanUrl.match(/\)/g) || []).length;
    if (closeParens > openParens) {
      const excess = closeParens - openParens;
      const trailingClosing = cleanUrl.slice(-excess);
      if (/^\)+$/.test(trailingClosing)) {
        trailingPunct = trailingClosing + trailingPunct;
        cleanUrl = cleanUrl.slice(0, -excess);
      }
    }

    // Peel off trailing sentence punctuation (.,;:!?)
    const punctMatch = cleanUrl.match(/[.,;:!?]+$/);
    if (punctMatch) {
      trailingPunct = punctMatch[0] + trailingPunct;
      cleanUrl = cleanUrl.slice(0, -punctMatch[0].length);
    }

    const testUrl = cleanUrl.toLowerCase().startsWith("www.") ? `https://${cleanUrl}` : cleanUrl;
    const sanitized = sanitizeEvidenceUrl(testUrl);

    if (sanitized) {
      return cleanUrl + trailingPunct;
    }

    return `[external link omitted]${trailingPunct}`;
  });
}
