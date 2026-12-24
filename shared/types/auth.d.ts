import type { Role } from '../domain/rbac'

declare module '#auth-utils' {
  interface User {
    id: string
    email: string
    displayName: string
    role: Role
    /** ISO time a demo account disappears; null for real accounts. */
    demoExpiresAt: string | null
  }

  interface SecureSessionData {
    /** Must match `users.session_version`, or the session is revoked. */
    sessionVersion: number
  }
}

export {}
