import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { categoryNamesProblem } from '../../shared/domain/categories'
import type { CategoryBudget } from '../../shared/domain/summary'
import type { useDb } from './db'
import { schema } from './db'

const amount = z.number().min(0).max(1_000_000_000)

/** A trip's whole budget. Categories without an `id` are new. */
export const budgetsSchema = z.object({
  categories: z.array(z.object({
    id: z.string().uuid().optional(),
    name: z.string().trim(),
    amount
  })).superRefine((categories, ctx) => {
    const problem = categoryNamesProblem(categories.map(c => c.name))
    if (problem) ctx.addIssue({ code: 'custom', message: problem })
  }),
  perDiem: amount
})

/** The order a trip's categories are shown in everywhere. */
export const categoryOrder = [asc(schema.tripBudgets.position), asc(schema.tripBudgets.id)]

export async function loadCategories(db: ReturnType<typeof useDb>, tripId: string): Promise<CategoryBudget[]> {
  return await db
    .select({
      id: schema.tripBudgets.id,
      kind: schema.tripBudgets.kind,
      name: schema.tripBudgets.name,
      amount: schema.tripBudgets.amount
    })
    .from(schema.tripBudgets)
    .where(eq(schema.tripBudgets.tripId, tripId))
    .orderBy(...categoryOrder)
}

/** Refuses a category that is missing or belongs to another trip. */
export async function requireTripCategory(
  db: ReturnType<typeof useDb>,
  tripId: string,
  categoryId: string
): Promise<void> {
  const [found] = await db
    .select({ id: schema.tripBudgets.id })
    .from(schema.tripBudgets)
    .where(and(eq(schema.tripBudgets.id, categoryId), eq(schema.tripBudgets.tripId, tripId)))
    .limit(1)
  if (!found) throw createError({ statusCode: 400, statusMessage: 'Choose a category from this trip' })
}

/** Whether the database refused a delete because expenses still point at the row. */
export function isStillReferenced(error: unknown): boolean {
  const { code, cause } = error as { code?: string, cause?: { code?: string } }
  return code === '23503' || cause?.code === '23503'
}
