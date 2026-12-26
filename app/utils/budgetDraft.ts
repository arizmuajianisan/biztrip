import type { CategoryInput } from '#shared/domain/categories'

/** One editable category row. */
export interface CategoryDraft {
  /** Identifies the row on screen: new rows have no id, and names can repeat while typing. */
  key: number
  id?: string
  name: string
  amount: number
  /** Has expenses, so it cannot be removed. */
  inUse: boolean
}

export interface BudgetDraft { categories: CategoryDraft[], perDiem: number }

let lastKey = 0

export function draftCategory(name = ''): CategoryDraft {
  return { key: ++lastKey, name, amount: 0, inUse: false }
}

/** The budget as the API expects it. */
export function budgetsBody(draft: BudgetDraft): { categories: CategoryInput[], perDiem: number } {
  return {
    categories: draft.categories.map(({ id, name, amount }) => ({ id, name, amount })),
    perDiem: draft.perDiem
  }
}
