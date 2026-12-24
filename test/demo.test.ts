import { describe, expect, it } from 'vitest'
import { EXPENSE_CATEGORIES } from '../shared/domain/categories'
import { buildDemoTrip } from '../shared/domain/demo'
import { toHome } from '../shared/domain/money'
import { computeSummary } from '../shared/domain/summary'

const demo = buildDemoTrip(new Date('2026-03-02T10:00:00Z'))

describe('buildDemoTrip', () => {
  it('is dated around today, across a month boundary', () => {
    expect(demo.startDate).toBe('2026-02-27')
    expect(demo.endDate).toBe('2026-03-03')
    for (const e of demo.expenses) {
      expect(e.spentAt >= demo.startDate && e.spentAt <= '2026-03-02').toBe(true)
    }
  })

  it('budgets every category once', () => {
    expect(demo.budgets.map(b => b.category).sort()).toEqual([...EXPENSE_CATEGORIES].sort())
  })

  it('shows an overspent category and money to return', () => {
    const summary = computeSummary({
      homeCurrency: demo.homeCurrency,
      budgets: demo.budgets,
      expenses: demo.expenses.map(e => ({
        category: e.category,
        amountHome: toHome(e.amount, e.rate, demo.homeCurrency)
      })),
      advanceHome: demo.advance
    })
    expect(summary.perCategory.filter(c => c.overBy > 0).map(c => c.category)).toEqual(['taxi_bus'])
    expect(summary.returnToCompany).toBe(152.05)
  })
})
