export const ROLES = ['superadmin', 'admin', 'user'] as const
export type Role = typeof ROLES[number]

export type Action = 'manage_users' | 'own_trips' | 'any_trips'

/**
 * Admin and superadmin have identical reach over trip data; they differ only in
 * user management, where creating or promoting a privileged account stays
 * superadmin-only (see `assertMayAssignRole`).
 */
const MATRIX: Record<Role, Action[]> = {
  superadmin: ['manage_users', 'own_trips', 'any_trips'],
  admin: ['manage_users', 'own_trips', 'any_trips'],
  user: ['own_trips']
}

export function can(role: Role, action: Action): boolean {
  return MATRIX[role]?.includes(action) ?? false
}

/** An admin looks after plain users; privileged accounts answer to a superadmin. */
export function mayManageAccount(actorRole: Role, targetRole: Role): boolean {
  return can(actorRole, 'manage_users') && (actorRole === 'superadmin' || targetRole === 'user')
}

export const ROLE_LABELS: Record<Role, string> = {
  superadmin: 'Super Admin',
  admin: 'Admin',
  user: 'User'
}
