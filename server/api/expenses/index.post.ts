import { toHome } from '../../../shared/domain/money'
import { schema, useDb } from '../../utils/db'
import { requireTripCategory } from '../../utils/budget'
import { expenseCreateSchema, nextSortIndex, resolveRate } from '../../utils/expense'
import { assertTripOpen, requireTrip } from '../../utils/guard'
import { assertExpenseQuota } from '../../utils/quota'
import { validate } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  const input = validate(expenseCreateSchema, await readBody(event))
  const trip = await requireTrip(event, input.tripId)
  assertTripOpen(trip)

  const db = useDb(event)
  await requireTripCategory(db, trip.id, input.categoryId)
  await assertExpenseQuota(db, trip.id)

  const { rate, source } = await resolveRate(input.currency, trip.homeCurrency, input.spentAt, input.fxRate)

  const [expense] = await db.insert(schema.expenses).values({
    tripId: trip.id,
    categoryId: input.categoryId,
    amount: input.amount,
    currency: input.currency,
    fxRateToHome: rate,
    amountHome: toHome(input.amount, rate, trip.homeCurrency),
    rateSource: source,
    spentAt: input.spentAt,
    sortIndex: await nextSortIndex(db, trip.id, input.spentAt),
    note: input.note || null
  }).returning()

  setResponseStatus(event, 201)
  return expense!
})
