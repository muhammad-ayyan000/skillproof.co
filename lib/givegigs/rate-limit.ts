/**
 * GiveGigs Partner API — Key-Specific Rate Limiter
 *
 * Contract:
 * - Rate limit: 100 requests per minute per authenticated partner key hash.
 * - Identity: Strictly bound to the verified SHA-256 `key_hash`. Never relies on client-supplied data.
 * - Returns: standard rate limit metadata including remaining quota and reset window in seconds.
 *
 * Durability & Atomic EVAL Architecture:
 * - Upstash REST `/pipeline` is explicitly NOT atomic (operations may partially succeed or leave dangling keys).
 * - Genuine atomicity is achieved using a Redis Lua script evaluated via Upstash REST EVAL.
 * - The Lua script atomically:
 *   1. Increments the key counter via `INCR`.
 *   2. Sets the 120-second TTL via `EXPIRE` ONLY when the counter is first created (`current == 1`).
 *   3. Returns the incremented count.
 * - In PRODUCTION (`NODE_ENV === "production"`):
 *   - Distributed rate limiting via Upstash Redis is STRICTLY REQUIRED.
 *   - If UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN is unconfigured, the limiter FAILS CLOSED (allowed = false, serviceUnavailable = true).
 *   - If Upstash Redis returns an HTTP error, malformed response, or network timeout, the limiter FAILS CLOSED (allowed = false, serviceUnavailable = true).
 *   - In-memory fallback is strictly FORBIDDEN in production under all circumstances.
 * - In NON-PRODUCTION (`NODE_ENV !== "production"`):
 *   - Uses Upstash Redis if configured; otherwise safely falls back to local in-memory window tracking for local testing/development.
 */

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetInSeconds: number;
  isDurable: boolean;
  serviceUnavailable?: boolean;
}

export const DEFAULT_LIMIT = 100;
export const WINDOW_SECONDS = 60;
export const TTL_SECONDS = 120; // 120 seconds TTL (WINDOW_SECONDS * 2)

/**
 * Genuinely atomic rate limiter script executed on Redis via EVAL.
 * 1. Atomically executes INCR.
 * 2. Conditionally sets EXPIRE only on counter creation (current == 1).
 * 3. Returns the incremented count.
 */
export const RATE_LIMIT_LUA_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return current
`.trim();

// In-memory store (PERMITTED ONLY when NODE_ENV !== "production")
interface WindowBucket {
  count: number;
  windowStart: number;
}

const inMemoryStore = new Map<string, WindowBucket>();

/**
 * Checks whether durable distributed rate limiting is configured in the environment.
 */
export function isDurableRateLimiterConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

/**
 * Evaluates the rate limit for an authenticated partner key hash.
 *
 * @param keyHash 64-character SHA-256 digest of the validated partner API key.
 * @param customLimit Optional limit override for testing.
 */
export async function checkPartnerRateLimit(
  keyHash: string,
  customLimit: number = DEFAULT_LIMIT
): Promise<RateLimitResult> {
  const isProduction = process.env.NODE_ENV === "production";
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  // 1. Production Fail-Closed Gate: missing Redis configuration MUST fail closed
  if (isProduction && (!upstashUrl || !upstashToken)) {
    console.error(
      "[GiveGigs RateLimiter] CRITICAL: Durable rate limiting (Upstash Redis) is not configured in production. Failing closed."
    );
    return {
      allowed: false,
      limit: customLimit,
      remaining: 0,
      resetInSeconds: WINDOW_SECONDS,
      isDurable: false,
      serviceUnavailable: true,
    };
  }

  // 2. Durable Upstash Redis path if configured
  if (upstashUrl && upstashToken) {
    try {
      const now = Math.floor(Date.now() / 1000);
      const windowKey = `gg_ratelimit:${keyHash}:${Math.floor(now / WINDOW_SECONDS)}`;
      const cleanEndpoint = upstashUrl.replace(/\/+$/, "");

      // Execute atomic Lua script via Upstash REST EVAL
      const evalResponse = await fetch(cleanEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          "EVAL",
          RATE_LIMIT_LUA_SCRIPT,
          "1",
          windowKey,
          String(TTL_SECONDS),
        ]),
      });

      if (evalResponse.ok) {
        const evalData = (await evalResponse.json()) as {
          result?: any;
          error?: string;
        };

        if (typeof evalData?.result === "number" && !evalData.error) {
          const currentCount = evalData.result;
          const resetInSeconds = WINDOW_SECONDS - (now % WINDOW_SECONDS);
          const remaining = Math.max(0, customLimit - currentCount);

          return {
            allowed: currentCount <= customLimit,
            limit: customLimit,
            remaining,
            resetInSeconds,
            isDurable: true,
            serviceUnavailable: false,
          };
        }
      }

      // Non-ok HTTP response, Redis error in payload, or malformed result
      console.error(
        "[GiveGigs RateLimiter] Upstash Redis EVAL error or malformed response payload."
      );
      if (isProduction) {
        return {
          allowed: false,
          limit: customLimit,
          remaining: 0,
          resetInSeconds: WINDOW_SECONDS,
          isDurable: true,
          serviceUnavailable: true,
        };
      }
    } catch (err) {
      console.error(
        "[GiveGigs RateLimiter] Upstash Redis network or fetch failure:",
        err
      );
      if (isProduction) {
        return {
          allowed: false,
          limit: customLimit,
          remaining: 0,
          resetInSeconds: WINDOW_SECONDS,
          isDurable: true,
          serviceUnavailable: true,
        };
      }
    }
  }

  // 3. Strict Production Isolation: under NO circumstances may in-memory store run in production
  if (isProduction) {
    return {
      allowed: false,
      limit: customLimit,
      remaining: 0,
      resetInSeconds: WINDOW_SECONDS,
      isDurable: false,
      serviceUnavailable: true,
    };
  }

  // 4. In-memory window store fallback (PERMITTED ONLY when NODE_ENV !== "production")
  const nowMs = Date.now();
  const windowMs = WINDOW_SECONDS * 1000;
  let bucket = inMemoryStore.get(keyHash);

  if (!bucket || nowMs - bucket.windowStart >= windowMs) {
    bucket = { count: 1, windowStart: nowMs };
    inMemoryStore.set(keyHash, bucket);
  } else {
    bucket.count += 1;
  }

  const elapsedMs = nowMs - bucket.windowStart;
  const resetInSeconds = Math.max(1, Math.ceil((windowMs - elapsedMs) / 1000));
  const remaining = Math.max(0, customLimit - bucket.count);

  return {
    allowed: bucket.count <= customLimit,
    limit: customLimit,
    remaining,
    resetInSeconds,
    isDurable: false,
    serviceUnavailable: false,
  };
}

/**
 * Resets the in-memory rate limit store (for test suite isolation).
 */
export function _resetRateLimitStoreForTesting(): void {
  inMemoryStore.clear();
}
