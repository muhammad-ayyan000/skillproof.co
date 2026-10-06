/**
 * GitHub REST API Client Service for SkillProof
 *
 * Implements least-privilege public-only OAuth authentication, token lifecycle,
 * bounded repository synchronization, and grant revocation.
 */

const GITHUB_API_URL = "https://api.github.com";
const GITHUB_OAUTH_URL = "https://github.com/login/oauth";
const API_VERSION = "2022-11-28";
const USER_AGENT = "SkillProof-Platform";

export interface GitHubOAuthTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
  error?: string;
  error_description?: string;
}

export interface GitHubUserProfile {
  id: string; // Stable numeric ID as string
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  bio: string | null;
  public_repos: number;
}

export interface GitHubPublicRepo {
  id: string;
  name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  topics: string[];
  fork: boolean;
  archived: boolean;
  visibility: string;
  pushed_at: string | null;
}

/**
 * Exchanges an OAuth authorization code and PKCE code_verifier for access credentials.
 */
export async function exchangeOAuthCode(
  code: string,
  codeVerifier: string,
  redirectUri: string
): Promise<GitHubOAuthTokenResponse> {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("GitHub OAuth credentials (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET) are not configured.");
  }

  const response = await fetch(`${GITHUB_OAUTH_URL}/access_token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub token exchange failed with status ${response.status}`);
  }

  const data: GitHubOAuthTokenResponse = await response.json();

  if (data.error) {
    throw new Error(data.error_description || data.error);
  }

  return data;
}

/**
 * Refreshes an expired access token using a refresh token (if expiring tokens are enabled).
 */
export async function refreshAccessToken(
  refreshToken: string
): Promise<GitHubOAuthTokenResponse> {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("GitHub OAuth credentials are not configured.");
  }

  const response = await fetch(`${GITHUB_OAUTH_URL}/access_token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub token refresh failed with status ${response.status}`);
  }

  const data: GitHubOAuthTokenResponse = await response.json();

  if (data.error) {
    throw new Error(data.error_description || data.error);
  }

  return data;
}

/**
 * Fetches the public profile information of the authenticated GitHub user.
 */
export async function fetchGitHubUser(accessToken: string): Promise<GitHubUserProfile> {
  const response = await fetch(`${GITHUB_API_URL}/user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": API_VERSION,
      "User-Agent": USER_AGENT,
    },
  });

  if (response.status === 401) {
    throw new Error("UNAUTHORIZED_TOKEN");
  }

  if (!response.ok) {
    throw new Error(`GitHub user profile fetch failed: HTTP ${response.status}`);
  }

  const data = await response.json();

  return {
    id: String(data.id),
    login: data.login,
    name: data.name || null,
    avatar_url: data.avatar_url,
    html_url: data.html_url,
    bio: data.bio || null,
    public_repos: data.public_repos || 0,
  };
}

/**
 * Fetches up to 100 public repositories owned by the user using bounded pagination (2 pages of 50).
 * Strictly guarantees that private repositories are not returned or stored.
 */
export async function fetchPublicRepositories(
  accessToken: string,
  username: string
): Promise<GitHubPublicRepo[]> {
  const repos: GitHubPublicRepo[] = [];
  const maxPages = 2; // Bounded: 2 pages * 50 per page = 100 repos max

  for (let page = 1; page <= maxPages; page++) {
    const url = `${GITHUB_API_URL}/users/${encodeURIComponent(
      username
    )}/repos?type=owner&sort=updated&per_page=50&page=${page}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION,
        "User-Agent": USER_AGENT,
      },
    });

    if (response.status === 401) {
      throw new Error("UNAUTHORIZED_TOKEN");
    }

    if (response.status === 403) {
      const remaining = response.headers.get("x-ratelimit-remaining");
      if (remaining === "0") {
        throw new Error("RATE_LIMIT_EXCEEDED");
      }
      throw new Error("FORBIDDEN_REQUEST");
    }

    if (!response.ok) {
      throw new Error(`Failed to fetch repositories: HTTP ${response.status}`);
    }

    const pageData = await response.json();
    if (!Array.isArray(pageData) || pageData.length === 0) {
      break;
    }

    for (const item of pageData) {
      // Hard defense-in-depth: assert public visibility
      if (item.private === true || item.visibility === "private") {
        continue;
      }

      repos.push({
        id: String(item.id),
        name: item.name,
        html_url: item.html_url,
        description: item.description || null,
        language: item.language || null,
        stargazers_count: item.stargazers_count || 0,
        forks_count: item.forks_count || 0,
        topics: Array.isArray(item.topics) ? item.topics : [],
        fork: Boolean(item.fork),
        archived: Boolean(item.archived),
        visibility: "public",
        pushed_at: item.pushed_at || null,
      });
    }

    // Check pagination link header
    const linkHeader = response.headers.get("Link");
    if (!linkHeader || !linkHeader.includes('rel="next"')) {
      break;
    }
  }

  return repos;
}

/**
 * Fetches the language byte breakdown for a specific repository.
 */
export async function fetchRepoLanguages(
  accessToken: string,
  owner: string,
  repo: string
): Promise<Record<string, number>> {
  try {
    const url = `${GITHUB_API_URL}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
      repo
    )}/languages`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION,
        "User-Agent": USER_AGENT,
      },
    });

    if (!response.ok) {
      return {};
    }

    const data = await response.json();
    return typeof data === "object" && data !== null ? data : {};
  } catch {
    return {};
  }
}

/**
 * Revokes an OAuth grant for an application and user on GitHub.
 * Best-effort execution using Basic Authentication (client_id:client_secret).
 */
export async function revokeOAuthGrant(accessToken: string): Promise<boolean> {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret || !accessToken) {
    return false;
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const response = await fetch(`${GITHUB_API_URL}/applications/${clientId}/grant`, {
      method: "DELETE",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION,
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify({
        access_token: accessToken,
      }),
    });

    return response.status === 204 || response.ok;
  } catch (error) {
    // Safe non-leaking error logging
    console.warn(
      `[GitHub Service] Remote grant revocation failed: ${
        error instanceof Error ? error.message : "Unknown network error"
      }`
    );
    return false;
  }
}
