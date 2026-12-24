import { findSessionUser } from '../utils/session'

/**
 * Runs whenever the app loads its session, so the UI reflects the current role
 * and a revoked user lands on the login page instead of a broken shell.
 */
export default defineNitroPlugin(() => {
  sessionHooks.hook('fetch', async (session, event) => {
    if (!session.user) return
    const user = await findSessionUser(event, session.user.id, session.secure?.sessionVersion)
    if (!user) {
      await clearUserSession(event)
      throw createError({ statusCode: 401, statusMessage: 'Session is no longer valid' })
    }
    session.user = user
  })
})
