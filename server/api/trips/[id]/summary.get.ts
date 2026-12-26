import { eq } from 'drizzle-orm'
import { computeSummary } from '../../../../shared/domain/summary'
import { loadCategories } from '../../../utils/budget'
import { schema, useDb } from '../../../utils/db'
import { requireTrip } from '../../../utils/guard'

export default defineEventHandler(async (event) => {
  const tripId = getRouterParam(event, 'id')!
  const trip = await requireTrip(event, tripId)
  const db = useDb(event)

  const [budgets, expenses] = await Promise.all([
    loadCategories(db, tripId),
    db.select().from(schema.expenses).where(eq(schema.expenses.tripId, tripId))
  ])

  return {
    trip,
    summary: computeSummary({
      homeCurrency: trip.homeCurrency,
      budgets,
      expenses,
      advanceHome: trip.temporaryPaymentAmountHome,
      additionalAdvanceHome: trip.additionalPaymentAmountHome
    })
  }
})
