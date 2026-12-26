import { PER_DIEM_NAME, type Category } from './categories'
import { roundMoney } from './money'

export interface CategoryBudget extends Category { amount: number }
export interface ExpenseInput { categoryId: string, amountHome: number }

export interface CategorySummary extends Category {
  allowance: number
  actual: number
  remaining: number
  overBy: number
  expenseCount: number
}

export interface TripSummary {
  /** Reimbursable categories in the trip's order, then Per Diem. */
  perCategory: CategorySummary[]
  reimbursableAllowance: number
  reimbursableActual: number
  budgetRemaining: number
  perDiemAllowance: number
  perDiemActual: number
  perDiemRemaining: number
  /** The main cash advance. */
  advanceBase: number
  /** Emergency top-up handed over on top of the main advance. */
  advanceAdditional: number
  /** Total cash the employee is holding: base + additional. */
  advanceHome: number
  /** The per diem the employee keeps — the full allowance, spent or not. */
  perDiemKept: number
  returnToCompany: number
  companyOwesEmployee: number
  isOverBudget: boolean
  overBudgetBy: number
}

/**
 * The single source of truth for every money figure the app shows.
 *
 * All inputs and outputs are in the trip's home currency. Per Diem is tracked
 * alongside the reimbursable categories but deliberately excluded from
 * `reimbursableActual`, and therefore from `returnToCompany` — it is the
 * employee's own money.
 */
export function computeSummary(input: {
  homeCurrency: string
  budgets: CategoryBudget[]
  expenses: ExpenseInput[]
  /** The main cash advance, in the home currency. */
  advanceHome: number
  /** Optional emergency top-up handed over on top of it, in the home currency. */
  additionalAdvanceHome?: number
}): TripSummary {
  const round = (value: number) => roundMoney(value, input.homeCurrency)

  const summarize = ({ id, kind, name, amount }: CategoryBudget): CategorySummary => {
    const spent = input.expenses.filter(e => e.categoryId === id)
    const allowance = round(amount)
    const actual = round(spent.reduce((sum, e) => sum + e.amountHome, 0))
    const remaining = round(allowance - actual)
    return {
      id,
      kind,
      name,
      allowance,
      actual,
      remaining,
      overBy: remaining < 0 ? -remaining : 0,
      expenseCount: spent.length
    }
  }

  const reimbursable = input.budgets.filter(b => b.kind === 'reimbursable').map(summarize)
  const perDiem = summarize(input.budgets.find(b => b.kind === 'per_diem')
    ?? { id: '', kind: 'per_diem', name: PER_DIEM_NAME, amount: 0 })

  const reimbursableAllowance = round(reimbursable.reduce((s, r) => s + r.allowance, 0))
  const reimbursableActual = round(reimbursable.reduce((s, r) => s + r.actual, 0))
  const budgetRemaining = round(reimbursableAllowance - reimbursableActual)

  const advanceBase = round(input.advanceHome)
  const advanceAdditional = round(input.additionalAdvanceHome ?? 0)
  const advanceHome = round(advanceBase + advanceAdditional)

  /*
   * The advance is one lump of cash that funds both the reimbursable spending
   * and the per diem. The per diem is a fixed entitlement the employee keeps
   * whether or not they spend it, so it must come out of the cash before the
   * remainder goes back — otherwise the unspent per diem gets clawed back and
   * the report contradicts its own "kept by the employee" line.
   */
  const perDiemKept = perDiem.allowance
  const returnToCompany = round(advanceHome - reimbursableActual - perDiemKept)

  return {
    perCategory: [...reimbursable, perDiem],
    reimbursableAllowance,
    reimbursableActual,
    budgetRemaining,
    perDiemAllowance: perDiem.allowance,
    perDiemActual: perDiem.actual,
    perDiemRemaining: perDiem.remaining,
    advanceBase,
    advanceAdditional,
    advanceHome,
    perDiemKept,
    returnToCompany,
    companyOwesEmployee: returnToCompany < 0 ? -returnToCompany : 0,
    isOverBudget: budgetRemaining < 0,
    overBudgetBy: budgetRemaining < 0 ? -budgetRemaining : 0
  }
}
