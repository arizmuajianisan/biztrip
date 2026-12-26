import { describe, expect, it } from 'vitest'
import { buildReport } from '../shared/domain/report'
import type { ReportExpense } from '../shared/domain/report'
import type { CategoryBudget } from '../shared/domain/summary'

/** A budget row whose id is a readable stand-in for the database's uuid. */
const budget = (id: string, amount: number, name = id): CategoryBudget =>
  ({ id, kind: id === 'per_diem' ? 'per_diem' : 'reimbursable', name, amount })

const expense = (over: Partial<ReportExpense & { categoryId: string }> = {}) => ({
  id: 'e1',
  spentAt: '2026-08-20',
  amount: 1500000,
  currency: 'IDR',
  fxRateToHome: 0.0096,
  amountHome: 14400,
  rateSource: 'api' as const,
  note: null,
  receiptCount: 2,
  createdAt: '2026-08-20T00:00:00Z',
  sortIndex: 1,
  categoryId: 'hotel',
  ...over
})

describe('buildReport', () => {
  it('lists reimbursable categories in budget order, without per diem', () => {
    const r = buildReport({
      homeCurrency: 'JPY',
      budgets: [budget('m', 0, 'Meals'), budget('per_diem', 0), budget('h', 0, 'Hotel Bill')],
      expenses: [],
      advanceHome: 0
    })
    expect(r.reimbursable.map(c => c.name)).toEqual(['Meals', 'Hotel Bill'])
  })

  it('separates per diem from the reimbursable sections', () => {
    const r = buildReport({
      homeCurrency: 'JPY',
      budgets: [budget('per_diem', 60000)],
      expenses: [expense({ categoryId: 'per_diem', id: 'p1', amountHome: 3000 })],
      advanceHome: 0
    })
    expect(r.perDiem.expenses).toHaveLength(1)
    expect(r.reimbursable.every(c => c.expenses.length === 0)).toBe(true)
    expect(r.summary.reimbursableActual).toBe(0)
    expect(r.summary.perDiemActual).toBe(3000)
  })

  it('itemizes expenses under their category and agrees with the summary', () => {
    const r = buildReport({
      homeCurrency: 'JPY',
      budgets: [budget('hotel', 90000)],
      expenses: [expense(), expense({ id: 'e2', amountHome: 10000 })],
      advanceHome: 200000
    })
    const hotel = r.reimbursable.find(c => c.id === 'hotel')!
    expect(hotel.expenses.map(e => e.id)).toEqual(['e1', 'e2'])
    expect(hotel.actual).toBe(24400)
    expect(r.summary.returnToCompany).toBe(175600)
  })

  /*
   * Regression: the report query had no ORDER BY, so same-day expenses came
   * back in whatever order Postgres chose — which shifts when a row is
   * updated. A return train journey could print above its outbound leg.
   * Only the date is recorded, so log time is the tie-break.
   */
  it('breaks same-date ties by the order the expenses were logged', () => {
    const r = buildReport({
      homeCurrency: 'JPY',
      budgets: [budget('train', 0)],
      expenses: [
        expense({ id: 'return', categoryId: 'train', spentAt: '2026-08-28', createdAt: '2026-09-01T04:29:55Z' }),
        expense({ id: 'outbound', categoryId: 'train', spentAt: '2026-08-28', createdAt: '2026-09-01T04:29:10Z' }),
        expense({ id: 'middle', categoryId: 'train', spentAt: '2026-08-28', createdAt: '2026-09-01T04:29:36Z' })
      ],
      advanceHome: 0
    })
    const train = r.reimbursable.find(c => c.id === 'train')!
    expect(train.expenses.map(e => e.id)).toEqual(['outbound', 'middle', 'return'])
  })

  /*
   * A leg added later (splitting one journey into two) is logged last but
   * belongs mid-sequence, so an explicit position must beat the log time.
   */
  it('honours the manual position ahead of the log time', () => {
    const r = buildReport({
      homeCurrency: 'JPY',
      budgets: [budget('train', 0)],
      expenses: [
        expense({ id: 'kikuna-to-hotel', categoryId: 'train', spentAt: '2026-08-28', sortIndex: 7, createdAt: '2026-09-01T04:29:55Z' }),
        expense({ id: 'shinyoko-to-kikuna', categoryId: 'train', spentAt: '2026-08-28', sortIndex: 6, createdAt: '2026-09-02T10:00:00Z' }),
        expense({ id: 'hotel-to-denki', categoryId: 'train', spentAt: '2026-08-28', sortIndex: 5, createdAt: '2026-09-01T04:29:10Z' })
      ],
      advanceHome: 0
    })
    const train = r.reimbursable.find(c => c.id === 'train')!
    expect(train.expenses.map(e => e.id))
      .toEqual(['hotel-to-denki', 'shinyoko-to-kikuna', 'kikuna-to-hotel'])
  })

  it('does not depend on the order rows arrive in', () => {
    const rows = [
      expense({ id: 'a', categoryId: 'train', spentAt: '2026-08-26', createdAt: '2026-09-01T04:26:51Z' }),
      expense({ id: 'b', categoryId: 'train', spentAt: '2026-08-26', createdAt: '2026-09-01T04:27:15Z' }),
      expense({ id: 'c', categoryId: 'train', spentAt: '2026-08-25', createdAt: '2026-09-01T04:25:14Z' })
    ]
    const forward = buildReport({ homeCurrency: 'JPY', budgets: [budget('train', 0)], expenses: rows, advanceHome: 0 })
    const reversed = buildReport({ homeCurrency: 'JPY', budgets: [budget('train', 0)], expenses: [...rows].reverse(), advanceHome: 0 })
    const ids = (r: typeof forward) =>
      r.reimbursable.find(c => c.id === 'train')!.expenses.map(e => e.id)
    expect(ids(forward)).toEqual(['c', 'a', 'b'])
    expect(ids(reversed)).toEqual(ids(forward))
  })

  it('sorts expenses within a category by date', () => {
    const r = buildReport({
      homeCurrency: 'JPY',
      budgets: [budget('hotel', 0)],
      expenses: [
        expense({ id: 'late', spentAt: '2026-08-25' }),
        expense({ id: 'early', spentAt: '2026-08-19' })
      ],
      advanceHome: 0
    })
    const hotel = r.reimbursable.find(c => c.id === 'hotel')!
    expect(hotel.expenses.map(e => e.id)).toEqual(['early', 'late'])
  })

  it('never lets per diem spending drive the return calculation', () => {
    const r = buildReport({
      homeCurrency: 'JPY',
      budgets: [budget('per_diem', 60000), budget('hotel', 90000)],
      expenses: [
        expense({ id: 'h', categoryId: 'hotel', amountHome: 50000 }),
        expense({ id: 'p', categoryId: 'per_diem', amountHome: 60000 })
      ],
      advanceHome: 200000
    })
    // 200000 cash − 50000 reimbursable − 60000 per diem entitlement
    expect(r.summary.returnToCompany).toBe(90000)
    expect(r.perDiem.actual).toBe(60000)
  })

  it('carries the additional emergency payment through to the report', () => {
    const r = buildReport({
      homeCurrency: 'JPY',
      budgets: [budget('per_diem', 30000), budget('hotel', 50000)],
      expenses: [expense({ id: 'h', categoryId: 'hotel', amountHome: 42285 })],
      advanceHome: 90000,
      additionalAdvanceHome: 5000
    })
    expect(r.summary.advanceBase).toBe(90000)
    expect(r.summary.advanceAdditional).toBe(5000)
    expect(r.summary.advanceHome).toBe(95000)
    expect(r.summary.returnToCompany).toBe(95000 - 42285 - 30000)
  })
})
