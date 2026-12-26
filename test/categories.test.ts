import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CATEGORY_NAMES,
  categoryIcon,
  categoryNamesProblem,
  planCategoryChanges,
  startingCategoryNames
} from '../shared/domain/categories'

const numbered = (count: number) => Array.from({ length: count }, (_, i) => `Category ${i + 1}`)

describe('categoryIcon', () => {
  const icon = (name: string) => categoryIcon({ kind: 'reimbursable', name })

  it('recognises a default name whatever its case or spacing', () => {
    expect(icon(' hotel bill ')).toBe('i-lucide-bed')
  })

  it('keeps the icon of an "Other" from an older trip', () => {
    expect(icon('Other')).toBe('i-lucide-ellipsis')
  })

  it('gives any other name a generic icon', () => {
    expect(icon('Meals')).toBe('i-lucide-tag')
    expect(icon('constructor')).toBe('i-lucide-tag')
  })

  it('goes by kind for per diem', () => {
    expect(categoryIcon({ kind: 'per_diem', name: 'Hotel Bill' })).toBe('i-lucide-wallet')
  })
})

describe('categoryNamesProblem', () => {
  it.each([
    ['no categories', []],
    ['the defaults', [...DEFAULT_CATEGORY_NAMES]],
    ['names outside the Latin alphabet', ['食事', '🍜 Food']],
    ['20 names', numbered(20)],
    ['a 40-character name', ['x'.repeat(40)]]
  ])('accepts %s', (_, names) => {
    expect(categoryNamesProblem(names)).toBeNull()
  })

  it.each([
    ['21 names', numbered(21)],
    ['an empty name', ['']],
    ['a blank name', ['   ']],
    ['a 41-character name', ['x'.repeat(41)]],
    ['names that differ only in case and spacing', ['Meals', ' meals ']],
    ['the reserved per diem name', ['per diem']]
  ])('refuses %s', (_, names) => {
    expect(categoryNamesProblem(names)).toEqual(expect.any(String))
  })

  // The message can become an HTTP status text, which cannot hold these letters.
  it('never repeats the name in its message', () => {
    expect(categoryNamesProblem(['食事', '食事'])).not.toContain('食事')
  })
})

describe('startingCategoryNames', () => {
  it('uses the six defaults when there is no previous trip', () => {
    expect(startingCategoryNames(undefined)).toEqual([
      'Air Ticket', 'Taxi & Bus', 'Hotel Bill', 'Train Fee', 'Travel Procedure Expense', 'Travel Insurance'
    ])
  })

  it('copies the previous names in order, without "Other"', () => {
    expect(startingCategoryNames(['Meals', 'other', 'Air Ticket'])).toEqual(['Meals', 'Air Ticket'])
  })

  it('respects a previous trip that had none', () => {
    expect(startingCategoryNames([])).toEqual([])
  })
})

describe('planCategoryChanges', () => {
  const current = [{ id: 'a', expenseCount: 2 }, { id: 'b', expenseCount: 0 }]

  it('separates what to update, add and remove', () => {
    expect(planCategoryChanges(current, [
      { id: 'a', name: ' Flights ', amount: 5 },
      { name: 'Meals', amount: 1 }
    ])).toEqual({
      update: [{ id: 'a', name: 'Flights', amount: 5, position: 0 }],
      insert: [{ name: 'Meals', amount: 1, position: 1 }],
      removeIds: ['b']
    })
  })

  it('refuses to remove a category with expenses', () => {
    expect(planCategoryChanges(current, [{ id: 'b', name: 'Bus', amount: 0 }])).toEqual({ error: 'in_use' })
  })

  it('refuses an id that is not on the trip', () => {
    expect(planCategoryChanges(current, [
      { id: 'a', name: 'Flights', amount: 0 },
      { id: 'zzz', name: 'Bus', amount: 0 }
    ])).toEqual({ error: 'unknown' })
  })

  it('refuses the same id twice', () => {
    expect(planCategoryChanges(current, [
      { id: 'a', name: 'Flights', amount: 0 },
      { id: 'a', name: 'Bus', amount: 0 }
    ])).toEqual({ error: 'unknown' })
  })
})
