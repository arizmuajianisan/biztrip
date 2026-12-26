import { describe, expect, it } from 'vitest'
import { computeSummary, type CategoryBudget } from '../shared/domain/summary'

/** A budget row whose id is a readable stand-in for the database's uuid. */
const budget = (id: string, amount: number, name = id): CategoryBudget =>
  ({ id, kind: id === 'per_diem' ? 'per_diem' : 'reimbursable', name, amount })

const budgets = [
  budget('air_ticket', 120000),
  budget('taxi_bus', 20000),
  budget('hotel', 90000),
  budget('train', 10000),
  budget('travel_procedure', 15000),
  budget('travel_insurance', 5000),
  budget('other', 10000),
  budget('per_diem', 60000)
]

describe('computeSummary', () => {
  it('keeps the order given, with per diem last', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets: [budget('per_diem', 1, 'Per Diem'), budget('m', 2, 'Meals'), budget('h', 3, 'Hotel Bill')],
      expenses: [],
      advanceHome: 0
    })
    expect(s.perCategory.map(r => r.name)).toEqual(['Meals', 'Hotel Bill', 'Per Diem'])
  })

  it('counts the expenses in each category', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets,
      expenses: [{ categoryId: 'hotel', amountHome: 1 }, { categoryId: 'hotel', amountHome: 0 }],
      advanceHome: 0
    })
    expect(s.perCategory.find(r => r.id === 'hotel')!.expenseCount).toBe(2)
    expect(s.perCategory.find(r => r.id === 'train')!.expenseCount).toBe(0)
  })

  it('decides what is reimbursable by kind, not by name', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets: [budget('p', 500, 'Pocket money'), budget('per_diem', 0)],
      expenses: [{ categoryId: 'p', amountHome: 300 }],
      advanceHome: 1000
    })
    expect(s.returnToCompany).toBe(700)
  })

  it('treats missing budget rows as zero allowance', () => {
    const s = computeSummary({ homeCurrency: 'JPY', budgets: [], expenses: [], advanceHome: 0 })
    expect(s.reimbursableAllowance).toBe(0)
    expect(s.perDiemAllowance).toBe(0)
  })

  it('excludes per diem from reimbursable totals', () => {
    const s = computeSummary({ homeCurrency: 'JPY', budgets, expenses: [], advanceHome: 0 })
    expect(s.reimbursableAllowance).toBe(270000)
    expect(s.perDiemAllowance).toBe(60000)
  })

  it('computes budget remaining from reimbursable actuals only', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets,
      expenses: [
        { categoryId: 'hotel', amountHome: 80000 },
        { categoryId: 'per_diem', amountHome: 50000 }
      ],
      advanceHome: 0
    })
    expect(s.reimbursableActual).toBe(80000)
    expect(s.budgetRemaining).toBe(190000)
    expect(s.perDiemActual).toBe(50000)
    expect(s.perDiemRemaining).toBe(10000)
  })

  it('per diem spending never affects return to company', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets,
      expenses: [
        { categoryId: 'hotel', amountHome: 80000 },
        { categoryId: 'per_diem', amountHome: 60000 }
      ],
      advanceHome: 200000
    })
    // 200000 advance − 80000 reimbursable − 60000 per diem entitlement
    expect(s.returnToCompany).toBe(60000)
    expect(s.companyOwesEmployee).toBe(0)
  })

  it('reports a negative return as company owing the employee', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets,
      expenses: [{ categoryId: 'air_ticket', amountHome: 250000 }],
      advanceHome: 200000
    })
    // 200000 − 250000 − 60000 per diem entitlement
    expect(s.returnToCompany).toBe(-110000)
    expect(s.companyOwesEmployee).toBe(110000)
  })

  it('flags over budget with the overage amount', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets,
      expenses: [{ categoryId: 'air_ticket', amountHome: 300000 }],
      advanceHome: 0
    })
    expect(s.isOverBudget).toBe(true)
    expect(s.overBudgetBy).toBe(30000)
  })

  it('is not over budget when exactly on budget', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets,
      expenses: [{ categoryId: 'air_ticket', amountHome: 270000 }],
      advanceHome: 0
    })
    expect(s.isOverBudget).toBe(false)
    expect(s.overBudgetBy).toBe(0)
  })

  it('reports per-category overage independently', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets,
      expenses: [{ categoryId: 'taxi_bus', amountHome: 25000 }],
      advanceHome: 0
    })
    const taxi = s.perCategory.find(r => r.id === 'taxi_bus')!
    expect(taxi.actual).toBe(25000)
    expect(taxi.remaining).toBe(-5000)
    expect(taxi.overBy).toBe(5000)
  })

  it('keeps the sign when per diem is overspent', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets,
      expenses: [{ categoryId: 'per_diem', amountHome: 70000 }],
      advanceHome: 0
    })
    expect(s.perDiemRemaining).toBe(-10000)
  })

  /*
   * Regression: the "Zero Ichi Matsuri" report told the employee to return
   * ¥46,145 while simultaneously stating they keep ¥13,598 of unspent Per
   * Diem. Both could not be true — the cash advance already contained the Per
   * Diem, so returning `advance − reimbursables` clawed the Per Diem back.
   */
  describe('per diem is funded out of the advance', () => {
    const realTrip = {
      budgets: [
        budget('hotel', 50000),
        budget('train', 10000),
        budget('per_diem', 30000)
      ],
      expenses: [
        { categoryId: 'hotel', amountHome: 42285 },
        { categoryId: 'train', amountHome: 6570 },
        { categoryId: 'per_diem', amountHome: 16402 }
      ],
      advanceHome: 90000,
      additionalAdvanceHome: 5000
    }

    it('deducts the per diem entitlement from the cash held', () => {
      const s = computeSummary(realTrip)
      expect(s.advanceHome).toBe(95000)
      expect(s.reimbursableActual).toBe(48855)
      expect(s.perDiemKept).toBe(30000)
      expect(s.returnToCompany).toBe(16145)
    })

    it('keeps the additional emergency payment out of the budget', () => {
      const s = computeSummary(realTrip)
      expect(s.advanceBase).toBe(90000)
      expect(s.advanceAdditional).toBe(5000)
      expect(s.reimbursableAllowance).toBe(60000)
    })

    /*
     * The invariant the old formula broke: whatever the employee does not
     * spend on reimbursables and does not return must equal the per diem
     * they were told they keep. Anything else is money appearing or vanishing.
     */
    it('reconciles — cash − reimbursables − return equals the per diem kept', () => {
      const s = computeSummary(realTrip)
      expect(s.advanceHome - s.reimbursableActual - s.returnToCompany).toBe(s.perDiemKept)
    })

    it('keeps the whole per diem entitlement even when none of it was spent', () => {
      const s = computeSummary({ homeCurrency: 'JPY', ...realTrip, expenses: [{ categoryId: 'hotel', amountHome: 42285 }] })
      expect(s.perDiemActual).toBe(0)
      expect(s.perDiemKept).toBe(30000)
      expect(s.returnToCompany).toBe(95000 - 42285 - 30000)
    })

    it('treats a missing additional payment as zero', () => {
      const s = computeSummary({ homeCurrency: 'JPY', ...realTrip, additionalAdvanceHome: undefined })
      expect(s.advanceAdditional).toBe(0)
      expect(s.advanceHome).toBe(90000)
      expect(s.returnToCompany).toBe(90000 - 48855 - 30000)
    })
  })

  it('rounds to whole yen', () => {
    const s = computeSummary({
      homeCurrency: 'JPY',
      budgets: [budget('other', 1000)],
      expenses: [
        { categoryId: 'other', amountHome: 333.33 },
        { categoryId: 'other', amountHome: 333.33 }
      ],
      advanceHome: 0
    })
    expect(s.reimbursableActual).toBe(667)
  })
})

describe('computeSummary in a currency with cents', () => {
  it('keeps the cents instead of rounding to whole units', () => {
    const s = computeSummary({
      homeCurrency: 'USD',
      budgets: [budget('hotel', 100.5), budget('per_diem', 20.25)],
      expenses: [{ categoryId: 'hotel', amountHome: 40.1 }, { categoryId: 'hotel', amountHome: 40.2 }],
      advanceHome: 150.75
    })
    expect(s.reimbursableActual).toBe(80.3)
    expect(s.budgetRemaining).toBe(20.2)
    expect(s.returnToCompany).toBe(50.2)
  })
})
