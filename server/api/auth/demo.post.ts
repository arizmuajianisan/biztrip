import { count, eq, gt, lt } from 'drizzle-orm'
import { DEMO_LIFETIME_HOURS, MAX_ACTIVE_DEMOS, buildDemoTrip } from '../../../shared/domain/demo'
import { toHome } from '../../../shared/domain/money'
import { schema, useDb } from '../../utils/db'
import { assertRateLimit } from '../../utils/rateLimit'
import { startSession } from '../../utils/session'
import { isSignupOpen } from '../../utils/signup'

/**
 * Gives a visitor a private, temporary account holding a sample trip, so they
 * can try everything without signing up or seeing anyone else's edits.
 */
export default defineEventHandler(async (event) => {
  if (!isSignupOpen(event)) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  await assertRateLimit(event, 'LOGIN_LIMITER', `demo:${getRequestHeader(event, 'cf-connecting-ip') ?? 'unknown'}`)

  const db = useDb(event)
  const now = new Date()

  // Swept here rather than on a schedule. Demos cannot upload files, so their
  // rows are all there is to remove.
  await db.delete(schema.users).where(lt(schema.users.demoExpiresAt, now))

  const [active] = await db.select({ total: count() }).from(schema.users)
    .where(gt(schema.users.demoExpiresAt, now))
  if ((active?.total ?? 0) >= MAX_ACTIVE_DEMOS) {
    throw createError({ statusCode: 503, statusMessage: 'The demo is busy right now. Try again later' })
  }

  const [account] = await db.insert(schema.users).values({
    email: `demo-${crypto.randomUUID()}@demo.invalid`,
    displayName: 'Demo traveller',
    demoExpiresAt: new Date(now.getTime() + DEMO_LIFETIME_HOURS * 3_600_000)
  }).returning()

  try {
    const demo = buildDemoTrip(now)
    const [trip] = await db.insert(schema.trips).values({
      userId: account!.id,
      name: demo.name,
      destinationCountry: demo.destinationCountry,
      defaultCurrency: demo.defaultCurrency,
      homeCurrency: demo.homeCurrency,
      settlementCurrency: demo.settlementCurrency,
      temporaryPaymentAmount: demo.advance,
      temporaryPaymentCurrency: demo.homeCurrency,
      temporaryPaymentAmountHome: demo.advance,
      additionalPaymentCurrency: demo.homeCurrency,
      startDate: demo.startDate,
      endDate: demo.endDate
    }).returning({ id: schema.trips.id })
    const tripId = trip!.id

    // The sample's readable ids become real ones. Budgets go first: expenses point at them.
    const categoryIds = new Map(demo.budgets.map(b => [b.id, crypto.randomUUID()]))
    await db.insert(schema.tripBudgets).values(demo.budgets.map((b, position) =>
      ({ ...b, tripId, id: categoryIds.get(b.id), position })))
    await Promise.all([
      db.insert(schema.tripCurrencies).values(demo.currencies.map(currency => ({ tripId, currency }))),
      db.insert(schema.expenses).values(demo.expenses.map(({ rate, categoryId, ...expense }) => ({
        tripId,
        ...expense,
        categoryId: categoryIds.get(categoryId)!,
        fxRateToHome: rate,
        amountHome: toHome(expense.amount, rate, demo.homeCurrency)
      })))
    ])

    await startSession(event, account!)
    setResponseStatus(event, 201)
    return { tripId }
  } catch (error) {
    await db.delete(schema.users).where(eq(schema.users.id, account!.id))
    throw error
  }
})
