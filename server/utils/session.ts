import { eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import type { User } from '#auth-utils'
import { schema, useDb } from './db'

type Account = Pick<typeof schema.users.$inferSelect,
  'id' | 'email' | 'displayName' | 'role' | 'demoExpiresAt' | 'sessionVersion'>

function toSessionUser(account: Account): User {
  return {
    id: account.id,
    email: account.email,
    displayName: account.displayName,
    role: account.role,
    demoExpiresAt: account.demoExpiresAt?.toISOString() ?? null
  }
}

/**
 * The live account behind a session cookie, or null if the session is no longer
 * valid. The cookie is sealed but never expires on the server, so on its own it
 * would keep a deactivated or demoted user signed in with their old role.
 *
 * Cookies issued before session versions existed count as version 0.
 */
export async function findSessionUser(
  event: H3Event,
  userId: string,
  sessionVersion: number | undefined
): Promise<User | null> {
  const [row] = await useDb(event).select({
    id: schema.users.id,
    email: schema.users.email,
    displayName: schema.users.displayName,
    role: schema.users.role,
    isActive: schema.users.isActive,
    sessionVersion: schema.users.sessionVersion,
    demoExpiresAt: schema.users.demoExpiresAt
  }).from(schema.users).where(eq(schema.users.id, userId)).limit(1)

  if (!row || !row.isActive || row.sessionVersion !== (sessionVersion ?? 0)) return null
  if (row.demoExpiresAt && row.demoExpiresAt <= new Date()) return null
  return toSessionUser(row)
}

/** Signs an account in on this device, leaving nothing of any earlier session. */
export async function startSession(event: H3Event, account: Account) {
  await replaceUserSession(event, {
    user: toSessionUser(account),
    secure: { sessionVersion: account.sessionVersion }
  })
}
