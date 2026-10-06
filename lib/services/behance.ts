/**
 * Behance Public URL Verification Service for SkillProof
 *
 * Validates, normalizes, and verifies public Behance profile and project URLs.
 * Provides SSRF protection and server-side public page reachability verification.
 */

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

export interface BehanceUrlVerificationResult {
  normalizedUrl: string;
  hostname: string;
  username: string | null;
  title: string | null;
  description: string | null;
  urlType: "profile" | "gallery";
  isReachable: boolean;
  verifiedAt: string;
}

/**
 * List of reserved top-level paths on Behance that are not user profiles.
 */
const RESERVED_BEHANCE_PATHS = new Set([
  "gallery",
  "project",
  "search",
  "hire",
  "joblist",
  "live",
  "discover",
  "galleries",
  "assets",
  "blog",
  "privacy",
  "terms",
  "about",
  "careers",
  "net",
  "for-you",
  "v2",
  "api",
]);

/**
 * Removes basic HTML tags and decodes common HTML entities for safety.
 */
function sanitizeText(input: string | null | undefined): string | null {
  if (!input) return null;
  const stripped = input.replace(/<[^>]*>?/gm, "").trim();
  if (!stripped) return null;

  return stripped
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .slice(0, 500); // limit length
}

/**
 * Validates that an input URL string is a legitimate, HTTPS Behance URL.
 * Enforces strict SSRF protection against private IPs, localhost, and non-Behance domains.
 */
export function validateBehanceUrl(inputUrl: string): {
  normalizedUrl: string;
  hostname: string;
  urlType: "profile" | "gallery";
  extractedUsername: string | null;
} {
  if (!inputUrl || typeof inputUrl !== "string") {
    throw new Error("Please enter a valid Behance profile or project URL.");
  }

  let trimmed = inputUrl.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    trimmed = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Please enter a valid Behance profile or project URL.");
  }

  // 1. Enforce HTTPS only
  if (parsed.protocol !== "https:") {
    throw new Error("Please enter a Behance.net URL.");
  }

  const hostname = parsed.hostname.toLowerCase();

  // 2. Reject localhost and IP addresses (SSRF Protection)
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(hostname) ||
    hostname.startsWith("10.") ||
    hostname.startsWith("192.168.") ||
    hostname.startsWith("169.254.") ||
    (hostname.startsWith("172.") &&
      parseInt(hostname.split(".")[1], 10) >= 16 &&
      parseInt(hostname.split(".")[1], 10) <= 31)
  ) {
    throw new Error("Please enter a Behance.net URL.");
  }

  // 3. Domain validation (must be legitimate Behance domain: behance.net or *.behance.net)
  const isBehanceDomain = hostname === "behance.net" || hostname.endsWith(".behance.net");
  if (!isBehanceDomain) {
    throw new Error("Please enter a Behance.net URL.");
  }

  // Clean pathname
  const pathSegments = parsed.pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  if (pathSegments.length === 0) {
    throw new Error("Please enter a valid Behance profile or project URL.");
  }

  let urlType: "profile" | "gallery" = "profile";
  let extractedUsername: string | null = null;
  let normalizedPath = "";

  const firstSeg = pathSegments[0].toLowerCase();

  if (firstSeg === "gallery" || firstSeg === "project") {
    // Gallery / Project URL: e.g. /gallery/123456789/project-name
    urlType = "gallery";
    if (pathSegments.length < 2) {
      throw new Error("Please enter a valid Behance profile or project URL.");
    }
    const projectId = pathSegments[1];
    const projectSlug = pathSegments[2] ? `/${pathSegments[2]}` : "";
    normalizedPath = `/gallery/${projectId}${projectSlug}`;
  } else {
    // Profile URL: e.g. /username
    if (RESERVED_BEHANCE_PATHS.has(firstSeg)) {
      throw new Error("This Behance section is not a public profile or project URL.");
    }
    // Profile username segment
    extractedUsername = pathSegments[0].replace(/^@/, "");
    normalizedPath = `/${extractedUsername}`;
  }

  const normalizedUrl = `https://www.behance.net${normalizedPath}`;

  return {
    normalizedUrl,
    hostname,
    urlType,
    extractedUsername,
  };
}

/**
 * Safely fetches the submitted Behance URL to verify reachability and extract public metadata.
 * Uses strict request timeout and redirect verification against SSRF.
 */
export async function verifyBehanceUrl(inputUrl: string): Promise<BehanceUrlVerificationResult> {
  const { normalizedUrl, hostname, urlType, extractedUsername } = validateBehanceUrl(inputUrl);

  const fetchHeaders = {
    "User-Agent": USER_AGENT,
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Ch-Ua": '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
    "Sec-Ch-Ua-Mobile": "?0",
    "Sec-Ch-Ua-Platform": '"Windows"',
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
    "Upgrade-Insecure-Requests": "1",
  };

  let response: Response;
  try {
    response = await fetch(normalizedUrl, {
      method: "GET",
      redirect: "follow",
      headers: fetchHeaders,
      signal: AbortSignal.timeout(10000),
    });
  } catch (fetchErr: unknown) {
    const errMessage = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
    if (errMessage.includes("aborted") || errMessage.includes("timeout")) {
      throw new Error("Verification timed out connecting to Behance. Please try again.");
    }
    throw new Error(`Failed to connect to Behance: ${errMessage}`);
  }

  if (response.status === 404) {
    throw new Error("Behance page not found (404). Please check the URL.");
  }

  if (response.status === 429 || response.status === 503) {
    throw new Error("Behance is temporarily unavailable or rate limited. Please try again later.");
  }

  if (response.status === 403) {
    throw new Error("Behance page access forbidden (403).");
  }

  if (!response.ok) {
    throw new Error(`Behance page returned HTTP ${response.status}. Make sure the URL is public and accessible.`);
  }

  // SSRF Check on final redirected URL
  if (response.url) {
    try {
      const finalUrl = new URL(response.url);
      const finalHost = finalUrl.hostname.toLowerCase();
      const isFinalBehance = finalHost === "behance.net" || finalHost.endsWith(".behance.net");
      if (finalUrl.protocol !== "https:" || !isFinalBehance) {
        throw new Error("Redirected to non-Behance host. Verification cancelled for security.");
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes("Redirected")) throw err;
      throw new Error("Invalid redirect URL encountered during verification.");
    }
  }

  // Limit read size to ~1MB
  const rawHtml = await response.text();
  const html = rawHtml.slice(0, 1024 * 1024);

  // Check if page rendered Behance 404 page title
  const titleTagMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const titleTagText = titleTagMatch?.[1] || "";
  if (/can't find that page|page not found|404/i.test(titleTagText)) {
    throw new Error("Behance page not found. Make sure the URL is a public profile or project.");
  }

  // Extract metadata
  let title: string | null = null;
  let description: string | null = null;
  let username: string | null = extractedUsername;

  // 1. og:title / title
  const ogTitleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);

  const rawTitle = ogTitleMatch?.[1] || titleTagText || null;
  if (rawTitle) {
    // Clean up "on Behance" or ":: Behance" suffix if present
    title = sanitizeText(
      rawTitle
        .replace(/\s*::\s*Behance\s*$/i, "")
        .replace(/\s*on\s+Behance\s*$/i, "")
        .replace(/\s*\|\s*Behance\s*$/i, "")
        .trim()
    );
  }

  // 2. og:description / description
  const ogDescMatch = html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i);
  const descMetaMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i);
  const rawDesc = ogDescMatch?.[1] || descMetaMatch?.[1] || null;
  description = sanitizeText(rawDesc);

  // 3. Username extraction from HTML if gallery URL
  if (!username && urlType === "gallery") {
    // Look for og:url or twitter:creator or author links
    const ogUrlMatch = html.match(/<meta\s+property=["']og:url["']\s+content=["']([^"']+)["']/i);
    if (ogUrlMatch?.[1]) {
      try {
        const ogParsed = new URL(ogUrlMatch[1]);
        const ogSegments = ogParsed.pathname.split("/").filter(Boolean);
        if (ogSegments.length === 1 && !RESERVED_BEHANCE_PATHS.has(ogSegments[0].toLowerCase())) {
          username = ogSegments[0].replace(/^@/, "");
        }
      } catch {
        // ignore
      }
    }

    // Alternative: author meta or link tag
    if (!username) {
      const authorMatch = html.match(/<meta\s+name=["']author["']\s+content=["']([^"']+)["']/i);
      if (authorMatch?.[1]) {
        const cleanAuthor = authorMatch[1].trim().replace(/^@/, "");
        if (/^[a-zA-Z0-9_-]{2,50}$/.test(cleanAuthor)) {
          username = cleanAuthor;
        }
      }
    }
  }

  return {
    normalizedUrl,
    hostname,
    username: username ? username.replace(/^@/, "") : null,
    title: title || (username ? `${username}'s Behance Portfolio` : "Behance Showcase"),
    description,
    urlType,
    isReachable: true,
    verifiedAt: new Date().toISOString(),
  };
}

