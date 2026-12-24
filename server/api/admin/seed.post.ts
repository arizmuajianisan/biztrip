import { eq } from 'drizzle-orm'
import type { Role } from '../../../shared/domain/rbac'
import { schema, useDb } from '../../utils/db'

const SEED_USERS: { email: string, displayName: string, role: Role }[] = [
  { email: 'superadmin@trip-ledger.local', displayName: 'Super Admin', role: 'superadmin' },
  { email: 'admin@trip-ledger.local', displayName: 'Admin', role: 'admin' },
  { email: 'user@trip-ledger.local', displayName: 'Traveller', role: 'user' }
]

/**
 * Idempotent seeder. Lives as a route rather than a script because `hashPassword`
 * is a Nitro-only auto-import, and because it must also be runnable against the
 * deployed Worker.
 */
export default defineEventHandler(async (event) => {
  const expected = useRuntimeConfig(event).seedToken
  if (!expected || getHeader(event, 'x-seed-token') !== expected) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const db = useDb(event)
  const results: string[] = []
  // Random and shown only in this response: fixed ones would be public knowledge.
  const passwords: Record<string, string> = {}

  for (const seed of SEED_USERS) {
    const [existing] = await db.select({ id: schema.users.id }).from(schema.users)
      .where(eq(schema.users.email, seed.email)).limit(1)
    if (existing) {
      results.push(`skipped ${seed.email}`)
      continue
    }
    const password = crypto.randomUUID()
    await db.insert(schema.users).values({
      email: seed.email,
      passwordHash: await hashPassword(password),
      displayName: seed.displayName,
      role: seed.role
    })
    passwords[seed.email] = password
    results.push(`created ${seed.email}`)
  }

  return { results, passwords }
})
