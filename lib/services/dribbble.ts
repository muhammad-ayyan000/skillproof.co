/**
 * Dribbble API Client Service for SkillProof
 *
 * Handles Dribbble OAuth code exchange, profile retrieval, and public shots synchronization.
 * Operates strictly server-side with zero token leakage.
 */

const DRIBBBLE_OAUTH_URL = "https://dribbble.com/oauth";
const DRIBBBLE_API_URL = "https://api.dribbble.com/v2";
const USER_AGENT = "SkillProof-Platform/1.0";

export interface DribbbleOAuthTokenResponse {
  access_token: string;
  token_type: string;
  scope?: string;
  created_at?: number;
  error?: string;
  error_description?: string;
}

export interface DribbbleUserProfile {
  id: string;
  name: string | null;
  username: string;
  html_url: string;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  website: string | null;
}

export interface DribbbleShot {
  id: string;
  title: string;
  description: string | null;
  html_url: string;
  published_at: string | null;
  updated_at: string | null;
  tags: string[];
  likes_count: number;
  comments_count: number;
  views_count: number;
}

/**
 * Removes basic HTML tags and decodes common HTML entities for safety.
 */
function sanitizeDescription(input: string | null | undefined): string | null {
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
    .slice(0, 500);
}

/**
 * Exchanges an OAuth authorization code for a Dribbble access token.
 */
export async function exchangeDribbbleOAuthCode(
  code: string,
  redirectUri: string
): Promise<DribbbleOAuthTokenResponse> {
  const clientId = process.env.DRIBBBLE_CLIENT_ID;
  const clientSecret = process.env.DRIBBBLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Dribbble OAuth credentials (DRIBBBLE_CLIENT_ID / DRIBBBLE_CLIENT_SECRET) are not configured.");
  }

  const response = await fetch(`${DRIBBBLE_OAUTH_URL}/token`, {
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
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`Dribbble token exchange failed with status ${response.status}: ${errorText}`);
  }

  const data: DribbbleOAuthTokenResponse = await response.json();

  if (data.error) {
    throw new Error(data.error_description || data.error);
  }

  if (!data.access_token) {
    throw new Error("Dribbble OAuth response did not contain an access_token.");
  }

  return data;
}

/**
 * Fetches the authenticated user's Dribbble profile.
 */
export async function fetchDribbbleUser(accessToken: string): Promise<DribbbleUserProfile> {
  const response = await fetch(`${DRIBBBLE_API_URL}/user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
  });

  if (response.status === 401) {
    throw new Error("UNAUTHORIZED_TOKEN");
  }

  if (!response.ok) {
    throw new Error(`Dribbble user profile fetch failed: HTTP ${response.status}`);
  }

  const data = await response.json();

  const id = String(data.id || data.pk || "");
  if (!id) {
    throw new Error("Dribbble profile response missing user ID.");
  }

  const username = data.username || data.login || `user_${id}`;
  const htmlUrl = data.html_url || data.url || `https://dribbble.com/${username}`;

  return {
    id,
    name: data.name || username,
    username,
    html_url: htmlUrl,
    avatar_url: data.avatar_url || data.avatar || null,
    bio: sanitizeDescription(data.bio),
    location: data.location || null,
    website: data.website || (typeof data.links === "object" ? data.links?.web : null) || null,
  };
}

/**
 * Fetches public shots published by the authenticated Dribbble user.
 */
export async function fetchDribbbleShots(accessToken: string): Promise<DribbbleShot[]> {
  try {
    const response = await fetch(`${DRIBBBLE_API_URL}/user/shots?per_page=50`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
    });

    if (response.status === 401) {
      throw new Error("UNAUTHORIZED_TOKEN");
    }

    if (response.status === 403 || response.status === 404) {
      return [];
    }

    if (!response.ok) {
      throw new Error(`Failed to fetch Dribbble shots: HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!Array.isArray(data)) {
      return [];
    }

    return data.map((item: any) => ({
      id: String(item.id),
      title: item.title || "Untitled Shot",
      description: sanitizeDescription(item.description),
      html_url: item.html_url || item.url || `https://dribbble.com/shots/${item.id}`,
      published_at: item.published_at || item.created_at || null,
      updated_at: item.updated_at || item.published_at || null,
      tags: Array.isArray(item.tags) ? item.tags : [],
      likes_count: typeof item.likes_count === "number" ? item.likes_count : 0,
      comments_count: typeof item.comments_count === "number" ? item.comments_count : 0,
      views_count: typeof item.views_count === "number" ? item.views_count : 0,
    }));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === "UNAUTHORIZED_TOKEN") throw err;
    console.warn("[Dribbble Service] Error fetching shots:", msg);
    return [];
  }
}
