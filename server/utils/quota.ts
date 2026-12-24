import { count, eq, sql } from 'drizzle-orm'
import {
  MAX_EXPENSES_PER_TRIP,
  MAX_STORAGE_BYTES_PER_USER,
  MAX_TRIPS_PER_USER,
  exceedsLimit
} from '../../shared/domain/limits'
import type { useDb } from './db'
import { schema } from './db'

type Db = ReturnType<typeof useDb>

export async function assertTripQuota(db: Db, ownerId: string) {
  const [row] = await db.select({ total: count() })
    .from(schema.trips).where(eq(schema.trips.userId, ownerId))
  if (exceedsLimit(row?.total ?? 0, 1, MAX_TRIPS_PER_USER)) {
    throw createError({ statusCode: 409, statusMessage: `Trip limit reached (${MAX_TRIPS_PER_USER} per user)` })
  }
}

export async function assertExpenseQuota(db: Db, tripId: string) {
  const [row] = await db.select({ total: count() })
    .from(schema.expenses).where(eq(schema.expenses.tripId, tripId))
  if (exceedsLimit(row?.total ?? 0, 1, MAX_EXPENSES_PER_TRIP)) {
    throw createError({ statusCode: 409, statusMessage: `Expense limit reached (${MAX_EXPENSES_PER_TRIP} per trip)` })
  }
}

/** Counts originals and display copies alike, across every trip the owner has. */
export async function assertStorageQuota(db: Db, ownerId: string, addingBytes: number) {
  const [row] = await db.select({
    total: sql<string>`coalesce(sum(${schema.receipts.size} + coalesce(${schema.receipts.displaySize}, 0)), 0)`
  })
    .from(schema.receipts)
    .innerJoin(schema.expenses, eq(schema.expenses.id, schema.receipts.expenseId))
    .innerJoin(schema.trips, eq(schema.trips.id, schema.expenses.tripId))
    .where(eq(schema.trips.userId, ownerId))
  if (exceedsLimit(Number(row?.total ?? 0), addingBytes, MAX_STORAGE_BYTES_PER_USER)) {
    throw createError({ statusCode: 413, statusMessage: 'Receipt storage is full. Delete old receipts to free space' })
  }
}
