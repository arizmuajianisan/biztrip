import { PER_DIEM_NAME } from './categories'
import type { CategoryBudget } from './summary'

export const DEMO_LIFETIME_HOURS = 24
/** Stops a flood of demos from filling the database; expired ones do not count. */
export const MAX_ACTIVE_DEMOS = 500

/** Fixed, so starting a demo never depends on the exchange-rate service. */
const JPY_TO_USD = 0.0062

interface DemoExpense {
  categoryId: string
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
  const yen = (categoryId: string, amount: number, offset: number, sortIndex: number, note: string): DemoExpense =>
    ({ categoryId, amount, currency: 'JPY', rate: JPY_TO_USD, spentAt: day(offset), sortIndex, note })

  // Readable ids: they only need to be unique here, and are replaced when stored.
  const category = (id: string, name: string, amount: number): CategoryBudget =>
    ({ id, kind: 'reimbursable', name, amount })
  const budgets: CategoryBudget[] = [
    category('air_ticket', 'Air Ticket', 850),
    category('taxi_bus', 'Taxi & Bus', 60),
    category('hotel', 'Hotel Bill', 400),
    category('train', 'Train Fee', 60),
    category('travel_procedure', 'Travel Procedure Expense', 0),
    category('travel_insurance', 'Travel Insurance', 0),
    category('phone', 'Phone & Data', 20),
    { id: 'per_diem', kind: 'per_diem', name: PER_DIEM_NAME, amount: 200 }
  ]

  const expenses: DemoExpense[] = [
    { categoryId: 'air_ticket', amount: 812.4, currency: 'USD', rate: 1, spentAt: day(-3), sortIndex: 1, note: 'Return flight to Tokyo' },
    yen('train', 3070, -3, 2, 'Airport express to the hotel'),
    yen('per_diem', 1350, -3, 3, 'Ramen near the station'),
    yen('hotel', 54000, -2, 1, 'Three nights'),
    yen('taxi_bus', 2800, -2, 2, 'Hotel to client office'),
    yen('per_diem', 4200, -2, 3, 'Dinner'),
    yen('phone', 2980, -1, 1, 'Travel SIM card'),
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
