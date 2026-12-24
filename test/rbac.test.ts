import { describe, expect, it } from 'vitest'
import { can, mayManageAccount } from '../shared/domain/rbac'

describe('can', () => {
  it('lets only admin and superadmin manage users', () => {
    expect(can('admin', 'manage_users')).toBe(true)
    expect(can('superadmin', 'manage_users')).toBe(true)
    expect(can('user', 'manage_users')).toBe(false)
  })

  it('lets every role work with their own trips', () => {
    expect(can('user', 'own_trips')).toBe(true)
    expect(can('superadmin', 'own_trips')).toBe(true)
    expect(can('admin', 'own_trips')).toBe(true)
  })

  it('lets admin and superadmin touch any user\'s trips, but not a plain user', () => {
    expect(can('superadmin', 'any_trips')).toBe(true)
    expect(can('admin', 'any_trips')).toBe(true)
    expect(can('user', 'any_trips')).toBe(false)
  })

  it('gives admin the same trip reach as superadmin', () => {
    for (const action of ['own_trips', 'any_trips'] as const) {
      expect(can('admin', action)).toBe(can('superadmin', action))
    }
  })
})

describe('mayManageAccount', () => {
  it('lets a superadmin manage every account', () => {
    for (const role of ['superadmin', 'admin', 'user'] as const) {
      expect(mayManageAccount('superadmin', role)).toBe(true)
    }
  })

  it('keeps an admin away from privileged accounts', () => {
    expect(mayManageAccount('admin', 'user')).toBe(true)
    expect(mayManageAccount('admin', 'admin')).toBe(false)
    expect(mayManageAccount('admin', 'superadmin')).toBe(false)
  })

  it('gives a plain user no account management at all', () => {
    expect(mayManageAccount('user', 'user')).toBe(false)
  })
})
