import { describe, expect, it } from 'vitest'
import { expenseUpdateSchema } from '../server/utils/expense'

describe('expenseUpdateSchema', () => {
  it('accepts a new category', () => {
    expect(expenseUpdateSchema.safeParse({ categoryId: crypto.randomUUID() }).success).toBe(true)
  })

  // Ignoring it would report success while the expense stayed in its old category.
  it('refuses the category sent by older versions of the page', () => {
    expect(expenseUpdateSchema.safeParse({ category: 'train', amount: 5 }).success).toBe(false)
  })
})
