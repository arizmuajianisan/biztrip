import { computeSummary, type CategoryBudget, type CategorySummary, type TripSummary } from './summary'

export interface ReportExpense {
  id: string
  spentAt: string
  amount: number
  currency: string
  fxRateToHome: number
  amountHome: number
  rateSource: 'api' | 'manual'
  note: string | null
  receiptCount: number
  /** Manual position within its day, set by reordering. */
  sortIndex: number
  /** Fallback tie-break when positions are equal: only a date is recorded. */
  createdAt: string
}

export interface ReportCategory extends CategorySummary {
  expenses: ReportExpense[]
}

export interface Report {
  summary: TripSummary
  reimbursable: ReportCategory[]
  perDiem: ReportCategory
}

/**
 * Groups itemized expenses under their category. Every total comes from
 * `computeSummary`, so the report can never disagree with the dashboard.
 */
export function buildReport(input: {
  homeCurrency: string
  budgets: CategoryBudget[]
  expenses: (ReportExpense & { categoryId: string })[]
  advanceHome: number
  additionalAdvanceHome?: number
}): Report {
  const summary = computeSummary({
    homeCurrency: input.homeCurrency,
    budgets: input.budgets,
    expenses: input.expenses.map(e => ({ categoryId: e.categoryId, amountHome: e.amountHome })),
    advanceHome: input.advanceHome,
    additionalAdvanceHome: input.additionalAdvanceHome
  })

  /*
   * Chronological, and fully determined by the data rather than by the order
   * rows happened to arrive in.
   *
   * Expenses carry a date but no time, so within a day the manual position
   * decides. That beats the log time because a leg added later — splitting one
   * journey into two — is logged last yet belongs mid-sequence. Log time then
   * id keep the result stable when positions tie.
   */
  const byWhenItHappened = (a: ReportExpense, b: ReportExpense) =>
    a.spentAt.localeCompare(b.spentAt)
    || a.sortIndex - b.sortIndex
    || a.createdAt.localeCompare(b.createdAt)
    || a.id.localeCompare(b.id)

  const withItems = (row: CategorySummary): ReportCategory => ({
    ...row,
    expenses: input.expenses
      .filter(e => e.categoryId === row.id)
      .map(({ categoryId: _categoryId, ...expense }) => expense)
      .sort(byWhenItHappened)
  })

  return {
    summary,
    reimbursable: summary.perCategory.filter(r => r.kind === 'reimbursable').map(withItems),
    perDiem: withItems(summary.perCategory.find(r => r.kind === 'per_diem')!)
  }
}
