import { eq } from 'drizzle-orm'
import { schema, useDb } from '../../utils/db'
import { requireUser } from '../../utils/guard'
import { deleteReceiptPrefix, tripPrefix } from '../../utils/r2'
import { isSignupOpen } from '../../utils/signup'

/**
 * Permanently removes the caller's own account and everything in it. Only where
 * people sign themselves up: on a company's copy the records are the company's.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  if (!isSignupOpen(event) || user.role !== 'user') {
    throw createError({ statusCode: 403, statusMessage: 'Ask an administrator to remove this account' })
  }

  const db = useDb(event)
  const trips = await db.select({ id: schema.trips.id }).from(schema.trips).where(eq(schema.trips.userId, user.id))

  // Files first: once the rows are gone nothing records where the files were.
  for (const trip of trips) await deleteReceiptPrefix(event, tripPrefix(trip.id))

  await db.delete(schema.users).where(eq(schema.users.id, user.id))
  await clearUserSession(event)
  return { ok: true }
})
