/**
 * Ceilings that keep one account from exhausting the shared database and
 * bucket. Set well above genuine use; they exist to stop abuse, not to ration.
 */
export const MAX_TRIPS_PER_USER = 100
export const MAX_EXPENSES_PER_TRIP = 500
/** Reimbursable categories only; Per Diem comes on top. */
export const MAX_CATEGORIES_PER_TRIP = 20
export const MAX_STORAGE_BYTES_PER_USER = 500 * 1024 * 1024

/** Whether `adding` more would take a running total past its ceiling. */
export function exceedsLimit(current: number, adding: number, limit: number): boolean {
  return current + adding > limit
}
