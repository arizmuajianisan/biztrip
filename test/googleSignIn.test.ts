import { describe, expect, it } from 'vitest'
import { decideGoogleSignIn, type KnownAccount } from '../shared/domain/googleSignIn'
import { safeRedirect } from '../shared/domain/redirect'

const gmail = { sub: 'g1', email: 'ann@gmail.com', email_verified: true }
const account = (over: Partial<KnownAccount> = {}): KnownAccount => ({ id: 'u1', isActive: true, googleId: null, ...over })
const decide = (over: Partial<Parameters<typeof decideGoogleSignIn>[0]> = {}) =>
  decideGoogleSignIn({ profile: gmail, byGoogleId: undefined, byEmail: undefined, openSignup: false, ...over })

describe('decideGoogleSignIn', () => {
  it('creates accounts only where sign-up is open', () => {
    expect(decide({ openSignup: true })).toEqual({ action: 'create' })
    expect(decide()).toEqual({ action: 'refuse', reason: 'google_no_account' })
  })

  it('signs in a linked account even after its address changed', () => {
    expect(decide({ byGoogleId: account({ googleId: 'g1' }) })).toEqual({ action: 'sign_in', userId: 'u1' })
  })

  it('links an existing account for Gmail and Workspace addresses', () => {
    expect(decide({ byEmail: account() })).toEqual({ action: 'link', userId: 'u1' })
    expect(decide({ profile: { ...gmail, email: 'ann@corp.com', hd: 'corp.com' }, byEmail: account() }))
      .toEqual({ action: 'link', userId: 'u1' })
  })

  it('does not link an address Google is not authoritative for', () => {
    expect(decide({ profile: { ...gmail, email: 'ann@corp.com' }, byEmail: account() }))
      .toEqual({ action: 'refuse', reason: 'google_link_refused' })
  })

  it('does not hand an account to a second Google identity', () => {
    expect(decide({ byEmail: account({ googleId: 'other' }) })).toEqual({ action: 'refuse', reason: 'google_link_refused' })
  })

  it('refuses unverified addresses and deactivated accounts', () => {
    expect(decide({ profile: { ...gmail, email_verified: false }, openSignup: true }))
      .toEqual({ action: 'refuse', reason: 'google_unverified' })
    expect(decide({ byEmail: account({ isActive: false }), openSignup: true }))
      .toEqual({ action: 'refuse', reason: 'google_deactivated' })
    expect(decide({ byGoogleId: account({ isActive: false }) }))
      .toEqual({ action: 'refuse', reason: 'google_deactivated' })
  })
})

describe('safeRedirect', () => {
  it('keeps local paths', () => {
    expect(safeRedirect('/trips/1?x=2')).toBe('/trips/1?x=2')
  })

  it('refuses anything that could leave the site', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', undefined, ['/a']]) {
      expect(safeRedirect(bad)).toBe('/')
    }
  })
})
