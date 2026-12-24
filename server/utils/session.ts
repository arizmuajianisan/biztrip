import { eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import type { User } from '#auth-utils'
import { schema, useDb } from './db'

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
    sessionVersion: schema.users.sessionVersion
  }).from(schema.users).where(eq(schema.users.id, userId)).limit(1)

  if (!row || !row.isActive || row.sessionVersion !== (sessionVersion ?? 0)) return null
  return { id: row.id, email: row.email, displayName: row.displayName, role: row.role }
}

/** Signs an account in on this device. */
export async function startSession(event: H3Event, account: User & { sessionVersion: number }) {
  await setUserSession(event, {
    user: { id: account.id, email: account.email, displayName: account.displayName, role: account.role },
    secure: { sessionVersion: account.sessionVersion }
  })
}
