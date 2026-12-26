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
    await db.exec(readFileSync(new URL(file, DIR), 'utf8'))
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
