import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const DIR = new URL('../server/database/migrations/', import.meta.url)

/** Runs the migrations numbered `from` to `to`, both included. */
async function migrate(db: PGlite, from: number, to: number) {
  const files = readdirSync(DIR).filter(f => f.endsWith('.sql')).sort()
  for (let n = from; n <= to; n++) {
    const file = files.find(f => f.startsWith(String(n).padStart(4, '0')))
    if (!file) throw new Error(`No migration ${n}`)
    // In a transaction, like drizzle-kit does.
    await db.transaction(tx => tx.exec(readFileSync(new URL(file, DIR), 'utf8')))
  }
}

const OLD_CATEGORIES = [
  'air_ticket', 'taxi_bus', 'hotel', 'train', 'travel_procedure', 'travel_insurance', 'other', 'per_diem'
]
const USER = '00000000-0000-4000-8000-000000000000'
const FULL = '00000000-0000-4000-8000-000000000001'
const DUPES = '00000000-0000-4000-8000-000000000002'
const SPARSE = '00000000-0000-4000-8000-000000000003'

let db: PGlite

async function rows<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows
}

async function addTrip(id: string) {
  await db.query(
    `INSERT INTO trips (id, user_id, name, destination_country, default_currency, start_date, end_date)
     VALUES ($1, $2, 'Trip', 'JP', 'JPY', '2026-01-01', '2026-01-05')`, [id, USER])
}

/** Writes the way the code did before categories were customisable. */
async function addOldBudget(tripId: string, category: string, amount: number) {
  await db.query('INSERT INTO trip_budgets (trip_id, category, amount) VALUES ($1, $2, $3)', [tripId, category, amount])
}

async function addOldExpense(tripId: string, category: string, amount: number, note: string) {
  await db.query(
    `INSERT INTO expenses (trip_id, category, amount, currency, fx_rate_to_home, amount_home, spent_at, note)
     VALUES ($1, $2, $3, 'JPY', 1, $3, '2026-01-02', $4)`, [tripId, category, amount, note])
}

const budgetTotals = () => rows(
  'SELECT trip_id, category, sum(amount) AS total FROM trip_budgets GROUP BY 1, 2 HAVING sum(amount) > 0 ORDER BY 1, 2')
const expenseTotals = () => rows(
  'SELECT trip_id, category, sum(amount_home) AS total FROM expenses GROUP BY 1, 2 ORDER BY 1, 2')

const categoriesOf = (tripId: string) => rows<{ name: string, kind: string, amount: string }>(
  'SELECT name, kind, amount::float AS amount FROM trip_budgets WHERE trip_id = $1 ORDER BY position', [tripId])

beforeAll(async () => {
  db = await PGlite.create()
  await migrate(db, 0, 7)
  await db.query('INSERT INTO users (id, email, display_name) VALUES ($1, \'a@example.com\', \'A\')', [USER])
  for (const id of [FULL, DUPES, SPARSE]) await addTrip(id)

  for (const [i, category] of OLD_CATEGORIES.entries()) {
    await addOldBudget(FULL, category, category === 'other' ? 0 : (i + 1) * 1000)
  }
  await addOldExpense(FULL, 'hotel', 700, 'full hotel')
  await addOldExpense(FULL, 'per_diem', 300, 'full per diem')

  await addOldBudget(DUPES, 'hotel', 100)
  await addOldBudget(DUPES, 'hotel', 50)
  await addOldExpense(DUPES, 'hotel', 80, 'dupes hotel')

  await addOldExpense(SPARSE, 'train', 40, 'sparse train')
}, 60_000)

afterAll(() => db.close())

describe('0008 custom categories', () => {
  let before: { budgets: unknown[], expenses: unknown[] }

  beforeAll(async () => {
    before = { budgets: await budgetTotals(), expenses: await expenseTotals() }
    await migrate(db, 8, 8)
  }, 60_000)

  it('keeps every category of an existing trip, including an empty "Other"', async () => {
    expect((await categoriesOf(FULL)).map(c => c.name)).toEqual([
      'Air Ticket', 'Taxi & Bus', 'Hotel Bill', 'Train Fee',
      'Travel Procedure Expense', 'Travel Insurance', 'Other', 'Per Diem'
    ])
  })

  it('merges duplicate rows', async () => {
    expect(await categoriesOf(DUPES)).toEqual([
      { name: 'Hotel Bill', kind: 'reimbursable', amount: 150 },
      { name: 'Per Diem', kind: 'per_diem', amount: 0 }
    ])
  })

  it('creates the rows an expense and per diem need', async () => {
    expect(await categoriesOf(SPARSE)).toEqual([
      { name: 'Train Fee', kind: 'reimbursable', amount: 0 },
      { name: 'Per Diem', kind: 'per_diem', amount: 0 }
    ])
  })

  it('links every expense to its own category on its own trip', async () => {
    const linked = await rows(
      `SELECT 1 FROM expenses e JOIN trip_budgets b
       ON b.id = e.category_id AND b.trip_id = e.trip_id AND b.category = e.category`)
    expect(linked).toHaveLength(4)
  })

  it('changes no total', async () => {
    expect(await budgetTotals()).toEqual(before.budgets)
    expect(await expenseTotals()).toEqual(before.expenses)
  })

  it('unlinks an expense whose category the old code changes', async () => {
    await db.exec('BEGIN')
    await db.query('UPDATE expenses SET category = \'train\' WHERE note = \'full hotel\'')
    const [row] = await rows('SELECT category_id FROM expenses WHERE note = \'full hotel\'')
    await db.exec('ROLLBACK')
    expect(row).toEqual({ category_id: null })
  })
})

describe('0009 drop category enum', () => {
  const OLD_NEW = '00000000-0000-4000-8000-000000000004'
  const NEW_NEW = '00000000-0000-4000-8000-000000000005'
  const MEALS = '00000000-0000-4000-8000-0000000000a1'

  const tripTotals = async () => ({
    budgets: await rows('SELECT trip_id, sum(amount) AS total FROM trip_budgets GROUP BY 1 ORDER BY 1'),
    expenses: await rows('SELECT trip_id, sum(amount_home) AS total FROM expenses GROUP BY 1 ORDER BY 1')
  })
  const categoryOfExpense = async (note: string) => (await rows<{ name: string }>(
    `SELECT b.name FROM expenses e JOIN trip_budgets b ON b.id = e.category_id AND b.trip_id = e.trip_id
     WHERE e.note = $1`, [note]))[0]?.name

  let before: Awaited<ReturnType<typeof tripTotals>>

  beforeAll(async () => {
    // The old code, still live after 0008: saves budgets by replacing the rows, adds a trip, edits an expense.
    await db.query('DELETE FROM trip_budgets WHERE trip_id = $1', [FULL])
    for (const category of OLD_CATEGORIES) await addOldBudget(FULL, category, 500)
    await addTrip(OLD_NEW)
    for (const category of OLD_CATEGORIES) await addOldBudget(OLD_NEW, category, 10)
    await addOldExpense(OLD_NEW, 'other', 5, 'old code other')
    await db.query('UPDATE expenses SET category = \'train\' WHERE note = \'full hotel\'')

    // The new code: never writes the old column.
    await addTrip(NEW_NEW)
    await db.query(
      `INSERT INTO trip_budgets (id, trip_id, kind, name, position, amount) VALUES
       ($1, $2, 'reimbursable', 'Meals', 0, 90), (gen_random_uuid(), $2, 'per_diem', 'Per Diem', 1, 20)`, [MEALS, NEW_NEW])
    await db.query(
      `INSERT INTO expenses (trip_id, category_id, amount, currency, fx_rate_to_home, amount_home, spent_at, note)
       VALUES ($1, $2, 60, 'JPY', 1, 60, '2026-01-02', 'new code meals')`, [NEW_NEW, MEALS])
    await db.query('UPDATE trip_budgets SET name = \'Rooms\' WHERE trip_id = $1 AND category = \'hotel\'', [DUPES])

    before = await tripTotals()
    await migrate(db, 9, 9)
  }, 60_000)

  it('links what the old code wrote after 0008', async () => {
    expect(await categoryOfExpense('old code other')).toBe('Other')
    expect(await categoryOfExpense('full hotel')).toBe('Train Fee')
    expect(await categoryOfExpense('full per diem')).toBe('Per Diem')
  })

  it('keeps what the new code wrote', async () => {
    expect(await categoryOfExpense('new code meals')).toBe('Meals')
    expect(await categoryOfExpense('dupes hotel')).toBe('Rooms')
    expect((await categoriesOf(NEW_NEW)).map(c => c.name)).toEqual(['Meals', 'Per Diem'])
  })

  it('changes no total', async () => {
    expect(await tripTotals()).toEqual(before)
  })

  it('refuses to delete a category with expenses', async () => {
    await expect(db.query('DELETE FROM trip_budgets WHERE id = $1', [MEALS])).rejects.toMatchObject({ code: '23503' })
  })

  it('refuses a second per diem on one trip', async () => {
    await expect(db.query(
      'INSERT INTO trip_budgets (trip_id, kind, name, position) VALUES ($1, \'per_diem\', \'Per Diem\', 9)', [NEW_NEW]
    )).rejects.toMatchObject({ code: '23505' })
  })

  it('still lets a trip, and then a user, be deleted with everything in them', async () => {
    await db.query('DELETE FROM trips WHERE id = $1', [NEW_NEW])
    expect(await rows('SELECT 1 FROM trip_budgets WHERE trip_id = $1', [NEW_NEW])).toEqual([])
    await db.query('DELETE FROM users WHERE id = $1', [USER])
    for (const table of ['trips', 'trip_budgets', 'expenses']) {
      expect(await rows(`SELECT 1 FROM ${table}`)).toEqual([])
    }
  })
})
