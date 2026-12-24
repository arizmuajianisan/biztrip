import { eq, sql } from 'drizzle-orm'
import { mayManageAccount } from '../../../shared/domain/rbac'
import { schema, useDb } from '../../utils/db'
import { requireRole } from '../../utils/guard'
import { assertMayAssignRole, userUpdateSchema } from '../../utils/user'
import { validate } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  const actor = await requireRole(event, 'manage_users')
  const userId = getRouterParam(event, 'id')!
  const input = validate(userUpdateSchema, await readBody(event))
  const db = useDb(event)

  const [target] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1)
  if (!target) throw createError({ statusCode: 404, statusMessage: 'User not found' })

  if (target.id !== actor.id && !mayManageAccount(actor.role, target.role)) {
    throw createError({ statusCode: 403, statusMessage: 'Only a superadmin may change a privileged account' })
  }

  // No locking yourself out and no self-promotion.
  if (target.id === actor.id) {
    if (input.isActive === false) {
      throw createError({ statusCode: 400, statusMessage: 'You cannot deactivate your own account' })
    }
    if (input.role !== undefined && input.role !== target.role) {
      throw createError({ statusCode: 400, statusMessage: 'You cannot change your own role' })
    }
  }

  if (input.role !== undefined && input.role !== target.role) {
    if (actor.role !== 'superadmin') {
      throw createError({ statusCode: 403, statusMessage: 'Only a superadmin may change a role' })
    }
    assertMayAssignRole(actor.role, input.role)
  }

  const patch: Partial<typeof schema.users.$inferInsert> = {}
  if (input.displayName !== undefined) patch.displayName = input.displayName
  if (input.role !== undefined) patch.role = input.role
  if (input.isActive !== undefined) patch.isActive = input.isActive
  if (input.password !== undefined) patch.passwordHash = await hashPassword(input.password)

  const revokesSessions = input.password !== undefined || input.isActive === false

  if (Object.keys(patch).length) {
    const [updated] = await db.update(schema.users).set({
      ...patch,
      ...(revokesSessions ? { sessionVersion: sql`${schema.users.sessionVersion} + 1` } : {})
    }).where(eq(schema.users.id, userId)).returning({ sessionVersion: schema.users.sessionVersion })

    // Changing your own password signs out your other devices, not this one.
    if (target.id === actor.id && revokesSessions && updated) {
      await setUserSession(event, { user: actor, secure: { sessionVersion: updated.sessionVersion } })
    }
  }

  return { ok: true }
})
