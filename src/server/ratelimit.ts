import { LIMITS, type RateBucket } from './config/limits'

export type RateDecision =
  | { allowed: true; remaining: number }
  | { allowed: false; reason: 'limited' | 'unavailable'; retryAfterSeconds: number }

/** Only the part of the Supabase client we use, so tests can pass a plain object. */
export interface RpcClient {
  rpc(
    fn: 'rate_limit_hit',
    args: { p_bucket: string; p_limit: number; p_window_seconds: number },
  ): PromiseLike<{ data: unknown; error: unknown }>
}

/**
 * Counts one request against the signed-in user's bucket (fixed window, in the database).
 * Fails CLOSED: if the limiter cannot answer, the request is not allowed.
 */
export async function checkRateLimit(client: RpcClient, bucket: RateBucket): Promise<RateDecision> {
  const { limit, windowSeconds } = LIMITS.rate[bucket]
  try {
    const { data, error } = await client.rpc('rate_limit_hit', {
      p_bucket: bucket.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()),
      p_limit: limit,
      p_window_seconds: windowSeconds,
    })
    const row = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined
    if (error || !row || typeof row.allowed !== 'boolean' || typeof row.hits !== 'number') {
      return { allowed: false, reason: 'unavailable', retryAfterSeconds: 30 }
    }
    if (row.allowed) return { allowed: true, remaining: Math.max(0, limit - row.hits) }
    const retry = typeof row.retry_after_seconds === 'number' ? row.retry_after_seconds : windowSeconds
    return { allowed: false, reason: 'limited', retryAfterSeconds: Math.max(1, retry) }
  } catch {
    return { allowed: false, reason: 'unavailable', retryAfterSeconds: 30 }
  }
}
