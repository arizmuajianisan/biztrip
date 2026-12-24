import { eq } from 'drizzle-orm'
import { schema, useDb } from '../../utils/db'
import { requireUser } from '../../utils/guard'
import { isSignupOpen } from '../../utils/signup'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const [row] = await useDb(event)
    .select({ googleId: schema.users.googleId, passwordHash: schema.users.passwordHash })
    .from(schema.users).where(eq(schema.users.id, user.id)).limit(1)

  return {
    google: !!row?.googleId,
    password: !!row?.passwordHash,
    canDelete: isSignupOpen(event) && user.role === 'user' && !user.demoExpiresAt
  }
})
