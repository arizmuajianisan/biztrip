export interface GoogleProfile {
  sub: string
  email: string
  email_verified?: boolean
  name?: string
  /** Set only for Google Workspace accounts. */
  hd?: string
}

export interface KnownAccount { id: string, isActive: boolean, googleId: string | null }

export type GoogleRefusal = 'google_unverified' | 'google_deactivated' | 'google_link_refused' | 'google_no_account'

export type GoogleDecision
  = | { action: 'sign_in' | 'link', userId: string }
    | { action: 'create' }
    | { action: 'refuse', reason: GoogleRefusal }

/**
 * Google is only authoritative for Gmail and Workspace addresses. A Google
 * account can carry any other address that was verified once, by whoever held it
 * then, so those must not unlock an account that already exists here.
 */
function googleOwnsAddress(profile: GoogleProfile): boolean {
  return profile.email.toLowerCase().endsWith('@gmail.com') || !!profile.hd
}

/** What to do with someone Google has just authenticated. */
export function decideGoogleSignIn(input: {
  profile: GoogleProfile
  byGoogleId: KnownAccount | undefined
  byEmail: KnownAccount | undefined
  openSignup: boolean
}): GoogleDecision {
  const { profile, byGoogleId, byEmail, openSignup } = input
  const refuse = (reason: GoogleRefusal): GoogleDecision => ({ action: 'refuse', reason })

  // The Google ID is permanent, so it wins even if the address has changed.
  if (byGoogleId) {
    return byGoogleId.isActive ? { action: 'sign_in', userId: byGoogleId.id } : refuse('google_deactivated')
  }
  if (!profile.email_verified) return refuse('google_unverified')

  if (byEmail) {
    if (!byEmail.isActive) return refuse('google_deactivated')
    if (byEmail.googleId || !googleOwnsAddress(profile)) return refuse('google_link_refused')
    return { action: 'link', userId: byEmail.id }
  }
  return openSignup ? { action: 'create' } : refuse('google_no_account')
}
