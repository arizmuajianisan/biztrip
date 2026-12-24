import { eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { decideGoogleSignIn, type GoogleProfile } from '../../../shared/domain/googleSignIn'
import { safeRedirect } from '../../../shared/domain/redirect'
import { schema, useDb } from '../../utils/db'
import { assertRateLimit } from '../../utils/rateLimit'
import { startSession } from '../../utils/session'
import { isSignupOpen } from '../../utils/signup'

const REDIRECT_COOKIE = 'login-redirect'

const fail = (event: H3Event, reason: string) => sendRedirect(event, `/login?error=${reason}`)

const oauth = defineOAuthGoogleEventHandler({
  config: { scope: ['openid', 'email', 'profile'], authorizationParams: { prompt: 'select_account' } },
  async onSuccess(event, { user }) {
    const profile = user as GoogleProfile
    const email = profile.email.toLowerCase()
    const db = useDb(event)

    const [[byGoogleId], [byEmail]] = await Promise.all([
      db.select().from(schema.users).where(eq(schema.users.googleId, profile.sub)).limit(1),
      db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1)
    ])

    const decision = decideGoogleSignIn({ profile, byGoogleId, byEmail, openSignup: isSignupOpen(event) })
    if (decision.action === 'refuse') return fail(event, decision.reason)

    let account = byGoogleId ?? byEmail
    if (decision.action === 'link') {
      await db.update(schema.users).set({ googleId: profile.sub }).where(eq(schema.users.id, decision.userId))
    } else if (decision.action === 'create') {
      [account] = await db.insert(schema.users).values({
        email,
        googleId: profile.sub,
        displayName: (profile.name?.trim() || email.split('@')[0]!).slice(0, 120)
      }).returning()
    }

    await startSession(event, account!)
    const target = safeRedirect(getCookie(event, REDIRECT_COOKIE))
    deleteCookie(event, REDIRECT_COOKIE, { path: '/' })
    return sendRedirect(event, target)
  },
  onError(event, error) {
    console.error('[google sign-in]', error.message)
    return fail(event, 'google_failed')
  }
})

/** Both the start of the flow and the address Google sends people back to. */
export default defineEventHandler(async (event) => {
  await assertRateLimit(event, 'LOGIN_LIMITER', `google:${getRequestHeader(event, 'cf-connecting-ip') ?? 'unknown'}`)

  const query = getQuery(event)
  // Without this, backing out at Google would send people straight back there.
  if (query.error) return fail(event, 'google_cancelled')

  if (!query.code) {
    setCookie(event, REDIRECT_COOKIE, safeRedirect(query.redirect), {
      httpOnly: true,
      secure: !import.meta.dev,
      sameSite: 'lax',
      maxAge: 600,
      path: '/'
    })
  }

  try {
    return await oauth(event)
  } catch (error) {
    console.error('[google sign-in]', error instanceof Error ? error.message : 'unknown error')
    return fail(event, 'google_failed')
  }
})
