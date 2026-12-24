import { z } from 'zod'
import { EXPENSE_CATEGORIES } from '../../shared/domain/categories'
import { toHome } from '../../shared/domain/money'
import { fetchRate } from './fx'

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
const currency = z.string().regex(/^[A-Z]{3}$/, 'Expected a 3-letter currency code')

export const budgetInputSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().min(0).max(1_000_000_000)
})

export const tripCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  destinationCountry: z.string().regex(/^[A-Z]{2}$/),
  /** Fixed for the life of the trip: every stored figure is converted into it. */
  homeCurrency: currency,
  defaultCurrency: currency,
  settlementCurrency: currency,
  startDate: isoDate,
  endDate: isoDate,
  currencies: z.array(currency).min(1).max(20),
  budgets: z.array(budgetInputSchema).max(EXPENSE_CATEGORIES.length),
  temporaryPayment: z.object({
    amount: z.number().min(0).max(1_000_000_000),
    currency,
    fxRate: z.number().positive().optional()
  }),
  additionalPayment: z.object({
    amount: z.number().min(0).max(1_000_000_000),
    currency,
    fxRate: z.number().positive().optional()
  }).optional(),
  userId: z.string().uuid().optional()
}).refine(v => v.endDate >= v.startDate, {
  message: 'End date must not be before the start date',
  path: ['endDate']
})

export const tripUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  destinationCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
  defaultCurrency: currency.optional(),
  settlementCurrency: currency.optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  currencies: z.array(currency).min(1).max(20).optional(),
  budgets: z.array(budgetInputSchema).max(EXPENSE_CATEGORIES.length).optional(),
  temporaryPayment: z.object({
    amount: z.number().min(0).max(1_000_000_000),
    currency,
    fxRate: z.number().positive().optional()
  }).optional(),
  additionalPayment: z.object({
    amount: z.number().min(0).max(1_000_000_000),
    currency,
    fxRate: z.number().positive().optional()
  }).optional(),
  status: z.enum(['active', 'closed']).optional(),
  /** Reassign the trip to another owner. Superadmin only — enforced in the handler. */
  userId: z.string().uuid().optional()
})

/**
 * Freezes the home-currency rate for a cash payment handed to the employee. Both the main
 * advance and the emergency top-up go through this, so they are valued the same
 * way and on the same date.
 */
export async function freezePayment(
  payment: { amount: number, currency: string, fxRate?: number },
  on: string,
  homeCurrency: string
): Promise<{ amount: number, currency: string, rate: number, amountHome: number }> {
  let rate = payment.fxRate
  if (payment.currency === homeCurrency) {
    rate = 1
  } else if (rate === undefined && payment.amount === 0) {
    // Nothing to convert, so a currency without a published rate is no obstacle.
    rate = 1
  } else if (rate === undefined) {
    try {
      rate = (await fetchRate(payment.currency, homeCurrency, on)).rate
    } catch {
      throw createError({ statusCode: 422, statusMessage: 'RATE_UNAVAILABLE' })
    }
  }
  return {
    amount: payment.amount,
    currency: payment.currency,
    rate,
    amountHome: toHome(payment.amount, rate, homeCurrency)
  }
}

/** Home + destination + settlement are always available, in a stable order. */
export function normalizeCurrencies(
  input: string[],
  homeCurrency: string,
  defaultCurrency: string,
  settlementCurrency: string
): string[] {
  return [...new Set([homeCurrency, defaultCurrency, settlementCurrency, ...input])]
}
