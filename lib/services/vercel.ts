/**
 * Vercel Public URL Verification Service for SkillProof
 *
 * Validates, normalizes, and verifies public Vercel project deployment URLs.
 * Provides SSRF protection and server-side reachability verification.
 */

const USER_AGENT = "SkillProof-Deployment-Verifier/1.0";

export interface VercelUrlVerificationResult {
  normalizedUrl: string;
  hostname: string;
  projectTitle: string;
  isReachable: boolean;
  verifiedAt: string;
  headers?: {
    server?: string | null;
    vercelId?: string | null;
  };
}

/**
 * Validates that an input URL string is a legitimate, HTTPS Vercel deployment URL.
 * Enforces strict SSRF protection against private IPs, localhost, and non-Vercel domains.
 */
export function validateVercelUrl(inputUrl: string): { normalizedUrl: string; hostname: string; projectTitle: string } {
  if (!inputUrl || typeof inputUrl !== "string") {
    throw new Error("Please provide a valid Vercel project URL.");
  }

  let trimmed = inputUrl.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    trimmed = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Invalid URL format. Please enter a valid URL like https://your-project.vercel.app.");
  }

  // 1. Enforce HTTPS only
  if (parsed.protocol !== "https:") {
    throw new Error("Only secure HTTPS Vercel URLs are allowed.");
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
    (hostname.startsWith("172.") && parseInt(hostname.split(".")[1], 10) >= 16 && parseInt(hostname.split(".")[1], 10) <= 31)
  ) {
    throw new Error("Invalid Vercel URL. Internal IP addresses and localhost are not allowed.");
  }

  // 3. Domain validation (must be legitimate Vercel domain pattern: *.vercel.app or *.now.sh)
  const isVercelApp = hostname.endsWith(".vercel.app") || hostname === "vercel.app";
  const isNowSh = hostname.endsWith(".now.sh") || hostname === "now.sh";

  if (!isVercelApp && !isNowSh) {
    throw new Error("Only legitimate Vercel deployment URLs (e.g., https://your-project.vercel.app) are allowed.");
  }

  // Derive human-readable project title from hostname
  let projectTitle = hostname.replace(/\.vercel\.app$/, "").replace(/\.now\.sh$/, "");
  projectTitle = projectTitle.split("-")[0] || projectTitle;
  const formattedTitle = projectTitle ? projectTitle.charAt(0).toUpperCase() + projectTitle.slice(1) : hostname;

  const normalizedUrl = `https://${hostname}${parsed.pathname === "/" ? "" : parsed.pathname}`;

  return {
    normalizedUrl,
    hostname,
    projectTitle: formattedTitle,
  };
}

/**
 * Safely fetches the submitted Vercel URL to verify reachability and live deployment status.
 * Uses strict request timeout and redirect handling.
 */
export async function verifyVercelUrl(inputUrl: string): Promise<VercelUrlVerificationResult> {
  const { normalizedUrl, hostname, projectTitle } = validateVercelUrl(inputUrl);

  try {
    // Attempt HEAD request first for fast verification with 7s timeout
    let response: Response;
    try {
      response = await fetch(normalizedUrl, {
        method: "HEAD",
        redirect: "manual",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(7000),
      });
    } catch {
      // Fallback to GET if HEAD fails or is rejected
      response = await fetch(normalizedUrl, {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(7000),
      });
    }

    const status = response.status;
    const isReachable = status < 500;

    if (!isReachable) {
      throw new Error(`Vercel deployment returned server error (HTTP ${status}).`);
    }

    const serverHeader = response.headers.get("server");
    const vercelIdHeader = response.headers.get("x-vercel-id");

    return {
      normalizedUrl,
      hostname,
      projectTitle,
      isReachable: true,
      verifiedAt: new Date().toISOString(),
      headers: {
        server: serverHeader,
        vercelId: vercelIdHeader,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("timeout") || message.includes("abort")) {
      throw new Error("Unable to verify Vercel URL: connection timed out. Make sure the project is live.");
    }
    if (message.includes("Only legitimate Vercel") || message.includes("Invalid Vercel URL")) {
      throw err;
    }
    throw new Error(`Unable to verify this Vercel URL.`);
  }
}
