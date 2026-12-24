import type { ExpenseCategory } from './categories'
import type { BudgetInput } from './summary'

export const DEMO_LIFETIME_HOURS = 24
/** Stops a flood of demos from filling the database; expired ones do not count. */
export const MAX_ACTIVE_DEMOS = 500

/** Fixed, so starting a demo never depends on the exchange-rate service. */
const JPY_TO_USD = 0.0062

interface DemoExpense {
  category: ExpenseCategory
  amount: number
  currency: string
  rate: number
  spentAt: string
  sortIndex: number
  note: string
}

/** A trip in progress, dated around `today` so it always looks current. */
export function buildDemoTrip(today: Date) {
  const day = (offset: number) =>
    new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10)
  const yen = (category: ExpenseCategory, amount: number, offset: number, sortIndex: number, note: string): DemoExpense =>
    ({ category, amount, currency: 'JPY', rate: JPY_TO_USD, spentAt: day(offset), sortIndex, note })

  const budgets: BudgetInput[] = [
    { category: 'air_ticket', amount: 850 },
    { category: 'taxi_bus', amount: 60 },
    { category: 'hotel', amount: 400 },
    { category: 'train', amount: 60 },
    { category: 'travel_procedure', amount: 0 },
    { category: 'travel_insurance', amount: 0 },
    { category: 'other', amount: 20 },
    { category: 'per_diem', amount: 200 }
  ]

  const expenses: DemoExpense[] = [
    { category: 'air_ticket', amount: 812.4, currency: 'USD', rate: 1, spentAt: day(-3), sortIndex: 1, note: 'Return flight to Tokyo' },
    yen('train', 3070, -3, 2, 'Airport express to the hotel'),
    yen('per_diem', 1350, -3, 3, 'Ramen near the station'),
    yen('hotel', 54000, -2, 1, 'Three nights'),
    yen('taxi_bus', 2800, -2, 2, 'Hotel to client office'),
    yen('per_diem', 4200, -2, 3, 'Dinner'),
    yen('other', 2980, -1, 1, 'Travel SIM card'),
    yen('taxi_bus', 7400, -1, 2, 'Late taxi after the last train')
  ]

  return {
    name: 'Tokyo client visit',
    destinationCountry: 'JP',
    defaultCurrency: 'JPY',
    homeCurrency: 'USD',
    settlementCurrency: 'USD',
    currencies: ['USD', 'JPY'],
    advance: 1600,
    startDate: day(-3),
    endDate: day(1),
    budgets,
    expenses
  }
}
