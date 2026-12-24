import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { schema, useDb } from '../../utils/db'
import { assertRateLimit } from '../../utils/rateLimit'
import { validate } from '../../utils/validate'

const body = z.object({
  email: z.string().email(),
  password: z.string().min(1)
})

export default defineEventHandler(async (event) => {
  // By address, not by email: keying on the email would let anyone lock a
  // stranger out of their own account.
  await assertRateLimit(event, 'LOGIN_LIMITER', getRequestHeader(event, 'cf-connecting-ip') ?? 'unknown')

  const { email, password } = validate(body, await readBody(event))
  const db = useDb(event)

  const [user] = await db.select().from(schema.users)
    .where(eq(schema.users.email, email.toLowerCase())).limit(1)

  // Deactivated accounts get the same generic error, so account status never leaks.
  const invalid = () => createError({ statusCode: 401, statusMessage: 'Invalid email or password' })
  if (!user || !user.isActive) throw invalid()
  if (!await verifyPassword(user.passwordHash, password)) throw invalid()

  await setUserSession(event, {
    user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role },
    secure: { sessionVersion: user.sessionVersion }
  })
  return { ok: true }
})
