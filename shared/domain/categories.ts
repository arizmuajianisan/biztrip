import { MAX_CATEGORIES_PER_TRIP } from './limits'

export const REIMBURSABLE_CATEGORIES = [
  'air_ticket',
  'taxi_bus',
  'hotel',
  'train',
  'travel_procedure',
  'travel_insurance',
  'other'
] as const

export const PER_DIEM = 'per_diem' as const

export const EXPENSE_CATEGORIES = [...REIMBURSABLE_CATEGORIES, PER_DIEM] as const

export type ExpenseCategory = typeof EXPENSE_CATEGORIES[number]

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  air_ticket: 'Air Ticket',
  taxi_bus: 'Taxi & Bus',
  hotel: 'Hotel Bill',
  train: 'Train Fee',
  travel_procedure: 'Travel Procedure Expense',
  travel_insurance: 'Travel Insurance',
  other: 'Other',
  per_diem: 'Per Diem'
}

export const CATEGORY_ICONS: Record<ExpenseCategory, string> = {
  air_ticket: 'i-lucide-plane',
  taxi_bus: 'i-lucide-bus',
  hotel: 'i-lucide-bed',
  train: 'i-lucide-train-front',
  travel_procedure: 'i-lucide-file-text',
  travel_insurance: 'i-lucide-shield-check',
  other: 'i-lucide-ellipsis',
  per_diem: 'i-lucide-wallet'
}

/** Per Diem is the employee's own money and never enters the return calculation. */
export function isReimbursable(category: ExpenseCategory): boolean {
  return category !== PER_DIEM
}

export type CategoryKind = 'reimbursable' | 'per_diem'

/** A trip's own category. Only `kind` carries meaning; the name is the traveller's. */
export interface Category { id: string, kind: CategoryKind, name: string }

/** A category as sent by the budget form. No `id` means it is new. */
export interface CategoryInput { id?: string, name: string, amount: number }

export const PER_DIEM_NAME = 'Per Diem'
export const MAX_CATEGORY_NAME_LENGTH = 40

/** What a first trip starts with. */
export const DEFAULT_CATEGORY_NAMES: readonly string[] = [
  'Air Ticket',
  'Taxi & Bus',
  'Hotel Bill',
  'Train Fee',
  'Travel Procedure Expense',
  'Travel Insurance'
]

const normalize = (name: string) => name.trim().toLowerCase()

const ICONS = new Map([
  ['air ticket', 'i-lucide-plane'],
  ['taxi & bus', 'i-lucide-bus'],
  ['hotel bill', 'i-lucide-bed'],
  ['train fee', 'i-lucide-train-front'],
  ['travel procedure expense', 'i-lucide-file-text'],
  ['travel insurance', 'i-lucide-shield-check'],
  ['other', 'i-lucide-ellipsis']
])

export function categoryIcon(category: Pick<Category, 'kind' | 'name'>): string {
  if (category.kind === 'per_diem') return 'i-lucide-wallet'
  return ICONS.get(normalize(category.name)) ?? 'i-lucide-tag'
}

/**
 * The first problem with a trip's category names, or null. The message never
 * repeats a name: it can end up in an HTTP status text, which only holds Latin letters.
 */
export function categoryNamesProblem(names: string[]): string | null {
  if (names.length > MAX_CATEGORIES_PER_TRIP) return `Use at most ${MAX_CATEGORIES_PER_TRIP} categories.`
  const seen = new Set<string>()
  for (const name of names) {
    const key = normalize(name)
    if (!key) return 'Give every category a name.'
    if (name.trim().length > MAX_CATEGORY_NAME_LENGTH) {
      return `Keep category names to ${MAX_CATEGORY_NAME_LENGTH} characters.`
    }
    if (key === normalize(PER_DIEM_NAME)) return 'Per Diem already has its own line.'
    if (seen.has(key)) return 'Two categories have the same name.'
    seen.add(key)
  }
  return null
}

/** Names for a new trip: those of the previous one, or the defaults without one. */
export function startingCategoryNames(previous?: string[]): string[] {
  if (!previous) return [...DEFAULT_CATEGORY_NAMES]
  // "Other" is no longer offered, so it should not linger from older trips.
  return previous.filter(name => normalize(name) !== 'other')
}

/** Works out how to turn a trip's categories into the submitted list. */
export function planCategoryChanges(
  current: { id: string, expenseCount: number }[],
  next: CategoryInput[]
): { error: 'unknown' | 'in_use' } | {
  insert: { name: string, amount: number, position: number }[]
  update: { id: string, name: string, amount: number, position: number }[]
  removeIds: string[]
} {
  const remaining = new Map(current.map(c => [c.id, c]))
  const insert = []
  const update = []
  for (const [position, { id, name, amount }] of next.entries()) {
    const row = { name: name.trim(), amount, position }
    if (id === undefined) insert.push(row)
    // Deleting as we go also catches the same id sent twice.
    else if (remaining.delete(id)) update.push({ id, ...row })
    else return { error: 'unknown' }
  }
  const removed = [...remaining.values()]
  if (removed.some(c => c.expenseCount > 0)) return { error: 'in_use' }
  return { insert, update, removeIds: removed.map(c => c.id) }
}
