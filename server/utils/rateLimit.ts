import type { H3Event } from 'h3'

interface RateLimiter { limit: (options: { key: string }) => Promise<{ success: boolean }> }
type LimiterName = 'LOGIN_LIMITER' | 'API_LIMITER'

/**
 * Cloudflare's rate-limit bindings, configured in `wrangler.jsonc`. Skipped when
 * the binding is absent so the app still runs outside Workers.
 */
export async function assertRateLimit(event: H3Event, name: LimiterName, key: string) {
  const env = event.context.cloudflare?.env as Partial<Record<LimiterName, RateLimiter>> | undefined
  const limiter = env?.[name]
  if (!limiter) return
  const { success } = await limiter.limit({ key })
  if (!success) {
    throw createError({ statusCode: 429, statusMessage: 'Too many attempts. Wait a minute and try again' })
  }
}
