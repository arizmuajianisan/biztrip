import { describe, expect, it } from 'vitest'
import { budgetsBody, draftCategory } from '../app/utils/budgetDraft'

describe('draftCategory', () => {
  it('gives each row its own key, so two unnamed rows stay apart', () => {
    expect(draftCategory().key).not.toBe(draftCategory().key)
  })
})

describe('budgetsBody', () => {
  it('sends ids of existing categories and only what the server needs', () => {
    expect(budgetsBody({
      categories: [
        { key: 1, id: 'a', name: 'Meals', amount: 5, inUse: true },
        { key: 2, name: 'Tips', amount: 0, inUse: false }
      ],
      perDiem: 7
    })).toEqual({
      categories: [{ id: 'a', name: 'Meals', amount: 5 }, { name: 'Tips', amount: 0 }],
      perDiem: 7
    })
  })
})
