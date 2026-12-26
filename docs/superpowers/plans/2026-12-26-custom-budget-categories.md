# Custom Budget Categories Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each trip have its own reimbursable categories (up to 20), starting from six defaults or the names used on the user's last trip.

**Architecture:** `trip_budgets` rows become the trip's categories (`kind`, `name`, `position`), and expenses point at them through `category_id` instead of an enum. Pure rules live in `shared/domain/`. The change ships as two pull requests, because the live code must keep working between the two migrations.

**Tech Stack:** Nuxt 4, Nuxt UI 4, Drizzle on Neon HTTP, zod 4, vitest 4; adds `@electric-sql/pglite` as a dev dependency to test migrations on a real Postgres without a server.

**Spec:** `docs/superpowers/specs/2026-12-26-custom-budget-categories-design.md`

## Global Constraints

- Defaults, in order: `Air Ticket`, `Taxi & Bus`, `Hotel Bill`, `Train Fee`, `Travel Procedure Expense`, `Travel Insurance`. "Other" is not a default.
- At most 20 reimbursable categories per trip; Per Diem is extra, fixed, and never reimbursable. Zero reimbursable categories is allowed.
- Names: trimmed, 1 to 40 characters, unique within the trip ignoring case, and never "Per Diem".
- Existing trips keep every category, including an empty "Other". No total may change.
- A category with expenses cannot be removed (409); renaming is always allowed.
- All validation runs before the first write. Budget writes go in one `db.batch`; neon-http has no interactive transactions.
- Never put a category name in `statusMessage`. It becomes an HTTP status text, which cannot hold names such as `食事`.
- Never run `pnpm db:migrate` or `pnpm deploy` against production outside Task 7. `drizzle-kit` reads `.env`, so point `NUXT_DB_URL` at a Neon development branch first.
- `pnpm test` must pass after every task. `pnpm typecheck` is expected to fail after Tasks 3 and 4 and must pass from Task 5 on.

## Review Focus

- A Japanese or emoji category name saves, displays, and never breaks an error response (Tasks 1 and 4).
- A browser tab left open across the deploy gets a 400 when it saves budgets, not a silent no-op (Task 4).
- A category id from another trip is refused, for both budgets and expenses (Tasks 1 and 4).
- An expense saved while someone removes its category never ends up without a category (Tasks 4 and 6).
- Deleting a trip or a user still works once expenses reference categories (Task 6).

---

## Pull request 1: feature and additive migration

Branch `feat/custom-categories` from `main`. The first commit is the spec and this plan.

### Task 1: Category rules

**Files:**
- Modify: `shared/domain/categories.ts`, `shared/domain/limits.ts`
- Test: `test/categories.test.ts` (new)

**Interfaces (produces):** keep the old exports until Task 5.

```ts
// limits.ts
export const MAX_CATEGORIES_PER_TRIP = 20
// categories.ts
export type CategoryKind = 'reimbursable' | 'per_diem'
export interface Category { id: string, kind: CategoryKind, name: string }
export interface CategoryInput { id?: string, name: string, amount: number }
export const PER_DIEM_NAME = 'Per Diem'
export const MAX_CATEGORY_NAME_LENGTH = 40
export const DEFAULT_CATEGORY_NAMES: readonly string[]
export function categoryIcon(category: Pick<Category, 'kind' | 'name'>): string
/** The first problem as a user-facing sentence, or null. Contains no category name. */
export function categoryNamesProblem(names: string[]): string | null
/** undefined means there is no previous trip. */
export function startingCategoryNames(previous?: string[]): string[]
export function planCategoryChanges(
  current: { id: string, expenseCount: number }[],
  next: CategoryInput[]
): { error: 'unknown' | 'in_use' } | {
  insert: { name: string, amount: number, position: number }[]
  update: { id: string, name: string, amount: number, position: number }[]
  removeIds: string[]
}
```

- [ ] **Step 1: Write the failing tests**

```ts
describe('categoryIcon', () => {
  // ' hotel bill ' -> i-lucide-bed; 'Other' -> i-lucide-ellipsis; 'Meals' -> i-lucide-tag
  // kind per_diem -> i-lucide-wallet whatever the name
})
describe('categoryNamesProblem', () => {
  // null for: [], DEFAULT_CATEGORY_NAMES, ['食事', '🍜 Food'], 20 distinct names, one 40-character name
  // a string for: 21 names, [''], ['   '], a 41-character name, ['Meals', ' meals '], ['per diem']
  // the message for ['食事', '食事'] does not contain '食事'
})
describe('startingCategoryNames', () => {
  // undefined -> the six defaults
  // ['Meals', 'other', 'Air Ticket'] -> ['Meals', 'Air Ticket']
  // [] -> []
})
describe('planCategoryChanges', () => {
  const current = [{ id: 'a', expenseCount: 2 }, { id: 'b', expenseCount: 0 }]
  // next [{id:'a',name:' Flights ',amount:5},{name:'Meals',amount:1}] ->
  //   update [{id:'a',name:'Flights',amount:5,position:0}]
  //   insert [{name:'Meals',amount:1,position:1}], removeIds ['b']
  // next [{id:'b',...}] -> { error: 'in_use' }
  // next contains id 'zzz' -> { error: 'unknown' }; the same id twice -> { error: 'unknown' }
})
```

Write each comment as one `it` with exactly those values.

- [ ] **Step 2:** `pnpm vitest run test/categories.test.ts`. Expected: FAIL, exports missing.
- [ ] **Step 3:** Implement. Reuse the icon values already in `CATEGORY_ICONS`.
- [ ] **Step 4:** `pnpm test && pnpm lint && pnpm typecheck`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: add custom category rules`.

### Task 2: Additive migration

**Files:**
- Modify: `server/database/schema.ts`, `package.json`, `pnpm-lock.yaml`
- Create: `server/database/migrations/0008_custom_categories.sql` and its generated snapshot
- Test: `test/migrations.test.ts` (new)

**Interfaces (produces):** Drizzle columns `tripBudgets.kind`, `.name`, `.position` and `expenses.categoryId`, plus `categoryKindEnum` (`category_kind`). Test helper `migrate(db: PGlite, from: number, to: number)`, which runs the numbered `.sql` files in order.

- [ ] **Step 1:** `pnpm add -D @electric-sql/pglite`.
- [ ] **Step 2: Write the failing test.** Apply 0000 to 0007, then insert one user and three trips:
  - `full`: all eight categories, with an empty `other`, one hotel and one per diem expense
  - `dupes`: two `hotel` rows of 100 and 50, and a hotel expense
  - `sparse`: no budget rows, and one `train` expense

  Then apply 0008 and assert:

```ts
// full: names in position order are the seven old labels, 'Other' included, then Per Diem
// dupes: exactly one 'Hotel Bill' row, amount 150
// sparse: 'Train Fee' with amount 0, and one per_diem row
// every trip has exactly one per_diem row
// every expense's category_id row has the same trip_id and the same old category
// sums of amount and amount_home per trip and category equal those read before 0008
// setting a linked expense's old category to 'train' sets its category_id to null
```

- [ ] **Step 3:** `pnpm vitest run test/migrations.test.ts`. Expected: FAIL, no 0008 file.
- [ ] **Step 4: Generate.** In `schema.ts`, make both `category` columns nullable and add the new columns as nullable, without a foreign key, plus index `expenses_category_id_idx`. Run `pnpm db:generate --name custom_categories`. Adding only, so it asks no rename questions.
- [ ] **Step 5: Append the backfill** to 0008, separated by `--> statement-breakpoint`. It only touches rows that still need it, because Task 6 runs it again.

```sql
-- Merge duplicate rows into one.
UPDATE trip_budgets b SET amount = r.total FROM (
  SELECT id, count(*) OVER p AS n, sum(amount) OVER p AS total,
    row_number() OVER (PARTITION BY trip_id, category ORDER BY kind NULLS LAST, id) AS rn
  FROM trip_budgets WHERE category IS NOT NULL
  WINDOW p AS (PARTITION BY trip_id, category)
) r WHERE b.id = r.id AND r.rn = 1 AND r.n > 1;
DELETE FROM trip_budgets b USING (
  SELECT id, row_number() OVER (PARTITION BY trip_id, category ORDER BY kind NULLS LAST, id) AS rn
  FROM trip_budgets WHERE category IS NOT NULL
) r WHERE b.id = r.id AND r.rn > 1;
-- Rows that an unlinked expense or Per Diem needs.
INSERT INTO trip_budgets (trip_id, category, amount)
SELECT DISTINCT e.trip_id, e.category, 0 FROM expenses e
WHERE e.category IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM trip_budgets x WHERE x.id = e.category_id)
  AND NOT EXISTS (SELECT 1 FROM trip_budgets b WHERE b.trip_id = e.trip_id AND b.category = e.category);
INSERT INTO trip_budgets (trip_id, category, amount)
SELECT t.id, 'per_diem', 0 FROM trips t
WHERE NOT EXISTS (SELECT 1 FROM trip_budgets b
  WHERE b.trip_id = t.id AND (b.kind = 'per_diem' OR b.category = 'per_diem'));
UPDATE trip_budgets SET
  kind = (CASE WHEN category = 'per_diem' THEN 'per_diem' ELSE 'reimbursable' END)::category_kind,
  name = CASE category
    WHEN 'air_ticket' THEN 'Air Ticket' WHEN 'taxi_bus' THEN 'Taxi & Bus'
    WHEN 'hotel' THEN 'Hotel Bill' WHEN 'train' THEN 'Train Fee'
    WHEN 'travel_procedure' THEN 'Travel Procedure Expense'
    WHEN 'travel_insurance' THEN 'Travel Insurance'
    WHEN 'other' THEN 'Other' ELSE 'Per Diem' END,
  position = array_position(enum_range(NULL::expense_category), category) - 1
WHERE kind IS NULL AND category IS NOT NULL;
UPDATE expenses e SET category_id = b.id FROM trip_budgets b
WHERE b.trip_id = e.trip_id AND b.category = e.category
  AND NOT EXISTS (SELECT 1 FROM trip_budgets x WHERE x.id = e.category_id);
```

  Then, in 0008 only, a trigger so an edit by the old code is linked again in Task 6 instead of keeping a stale link:

```sql
CREATE FUNCTION clear_expense_category_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.category_id := NULL; RETURN NEW; END $$;
CREATE TRIGGER expenses_clear_category_id BEFORE UPDATE OF category ON expenses
FOR EACH ROW WHEN (NEW.category IS DISTINCT FROM OLD.category)
EXECUTE FUNCTION clear_expense_category_id();
```

- [ ] **Step 6:** In `schema.ts`, mark the four new columns `.notNull()`, with a comment that the database enforces it from 0009. Do not generate again.
- [ ] **Step 7:** `pnpm test`. Expected: PASS.
- [ ] **Step 8:** Commit `feat: store categories per trip`.

### Task 3: Summary, report and demo data

**Files:**
- Modify: `shared/domain/summary.ts`, `shared/domain/report.ts`, `shared/domain/demo.ts`
- Test: `test/summary.test.ts`, `test/report.test.ts`, `test/demo.test.ts`

**Interfaces (produces):**

```ts
export interface CategoryBudget extends Category { amount: number }        // replaces BudgetInput
export interface ExpenseInput { categoryId: string, amountHome: number }
export interface CategorySummary extends Category {
  allowance: number, actual: number, remaining: number, overBy: number, expenseCount: number
}
```

- `computeSummary({ budgets: CategoryBudget[], ... })` returns `perCategory` as the reimbursable rows in the order given, then Per Diem. With no `per_diem` row it adds a zero one with id `''`. The other `TripSummary` fields and the money formulas do not change.
- `buildReport` takes expenses with `categoryId`. `Report` keeps its shape.
- `buildDemoTrip` returns `budgets: CategoryBudget[]` and expenses with `categoryId`, using readable ids such as `hotel`. "Other" becomes `{ id: 'phone', name: 'Phone & Data', amount: 20 }`.

- [ ] **Step 1: Update the tests.** Convert the fixtures to the new shapes and **leave every expected money figure as it is**. Replace the canonical-order tests, and "budgets every category once", with:

```ts
// summary: budgets given as Per Diem, 'Meals', 'Hotel Bill' -> names ['Meals', 'Hotel Bill', 'Per Diem']
// summary: two hotel expenses -> expenseCount 2; an unused category -> 0
// summary: a reimbursable category named 'Pocket money' reduces returnToCompany; kind decides, not name
// report: reimbursable names follow the budgets order and exclude Per Diem
// demo: names include 'Phone & Data' and not 'Other'; every expense's categoryId is a budget id
```

- [ ] **Step 2:** `pnpm test`. Expected: FAIL in these three files.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `pnpm test`. Expected: PASS, with the demo still returning `152.05`.
- [ ] **Step 5:** Commit `feat: calculate totals from each trip's categories`.

### Task 4: Server

**Files:**
- Create: `server/utils/budget.ts`
- Modify: `server/utils/trip.ts`, `server/utils/expense.ts`, `server/api/trips/index.{get,post}.ts`, `server/api/trips/[id]/{index.get,index.patch,summary.get}.ts`, `server/api/reports/[tripId].get.ts`, `server/api/expenses/{index.post,[id].patch}.ts`, `server/api/auth/demo.post.ts`
- Test: `test/budget.test.ts` (new)

**Interfaces (produces):**

```ts
// server/utils/budget.ts
export const budgetsSchema  // z.object({ categories: { id?: uuid, name, amount }[], perDiem: amount })
export async function loadCategories(db, tripId: string): Promise<CategoryBudget[]>  // by position, then id
export async function requireTripCategory(db, tripId: string, categoryId: string): Promise<void>
```

- Trip create and update keep the field name `budgets`, now with the object shape above, so an old tab's array fails validation.
- Expense create and update take `categoryId` (uuid) instead of `category`.
- `GET /api/trips` rows gain `categoryNames: string[]`: reimbursable only, in order.

- [ ] **Step 1: Write the failing tests** for `budgetsSchema`:

```ts
// accepts { categories: [{ name: ' 食事 ', amount: 1 }], perDiem: 0 } and returns the name '食事'
// accepts { categories: [], perDiem: 0 }
// rejects the old shape [{ category: 'hotel', amount: 1 }]
// rejects 21 categories, duplicate names, 'per diem', amount -1, and amount 1_000_000_001
```

- [ ] **Step 2:** `pnpm vitest run test/budget.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `budget.ts`.** The schema uses `categoryNamesProblem`. `requireTripCategory` throws 400 `Choose a category from this trip`. Import `createError` from `h3` if the test needs it.
- [ ] **Step 4: Reads.** Every query on `tripBudgets` is ordered by `position`, then `id`, and passes `kind`, `name` and `id` through.
- [ ] **Step 5: Create a trip.** Ignore any `id` sent. Insert the categories with their index as `position`, plus one `per_diem` row named `Per Diem`. Keep the existing manual rollback.
- [ ] **Step 6: Edit budgets.** Before the first write, including the trip update, count expenses per category and call `planCategoryChanges` with the reimbursable rows. `unknown` gives 400 `The categories changed. Reload and try again`; `in_use` gives 409 `A category with expenses cannot be removed`. Then run updates, inserts, deletes and the Per Diem amount in one `db.batch`. A foreign key error (`23503`, possibly on `error.cause`) gives the same 409.
- [ ] **Step 7: Expenses.** Call `requireTripCategory` on create, and on update when `categoryId` is sent.
- [ ] **Step 8: Demo.** Map the readable ids to `crypto.randomUUID()`, and insert the budgets before the expenses rather than in parallel.
- [ ] **Step 9:** `pnpm test && pnpm lint`. Expected: PASS.
- [ ] **Step 10:** Commit `feat: accept custom categories in the API`.

### Task 5: Screens

**Files:**
- Create: `app/utils/budgetDraft.ts`
- Modify: `app/components/trip/{BudgetForm,BudgetDialog,CategoryBars}.vue`, `app/components/expense/{ExpenseForm,ExpenseList}.vue`, `app/components/report/CategoryTable.vue`, `app/components/landing/Receipt.vue`, `app/pages/trips/new.vue`, `app/pages/trips/[id]/{index,report}.vue`, `shared/domain/categories.ts`, `README.md`

**Interfaces (produces):**

```ts
// app/utils/budgetDraft.ts
export interface CategoryDraft { key: number, id?: string, name: string, amount: number, inUse: boolean }
export interface BudgetDraft { categories: CategoryDraft[], perDiem: number }
export function draftCategory(name?: string): CategoryDraft          // unique key, amount 0
export function budgetsBody(draft: BudgetDraft): { categories: CategoryInput[], perDiem: number }
```

- [ ] **Step 1: `BudgetForm`** (`v-model: BudgetDraft`). Each row has the icon from `categoryIcon`, a name input (`maxlength` 40, `aria-label="Category name"`), the amount, and a remove button (`aria-label="Remove category"`) that is disabled when `inUse`. Below the rows: `Add category`, which focuses the new name and is disabled at 20, and an `N of 20` count. If any row is in use, show `Categories with expenses can't be removed.` Text on the page is used because tooltips do not open on phones. Per Diem and the totals stay as they are.
- [ ] **Step 2: `BudgetDialog`.** Build the draft from `perCategory` (`CategorySummary[]`), with `inUse` when `expenseCount > 0`. Show `categoryNamesProblem` instead of saving. The overspend warning becomes `This puts ${name} over budget — …`, matched by id.
- [ ] **Step 3: `new.vue`.** Add `categoryNames` to the `previous` transform and start the draft from `startingCategoryNames(previous.value?.[0]?.categoryNames)`. Check `categoryNamesProblem` in `submit`. The Budget card's text becomes `What you can spend per category. Rename, remove or add categories to match your form.`
- [ ] **Step 4: Expenses.** The page passes `summary.perCategory` as `categories` to `ExpenseForm` and `ExpenseList`. The form lists them in that order and sends `categoryId`. A new expense starts with nothing selected, placeholder `Choose a category`, and saving without one shows `Choose a category.` The list finds the name by `categoryId`, and shows `—` if it is missing during a refresh.
- [ ] **Step 5: Display.** `CategoryBars`, `CategoryTable`, the report and the landing receipt use `row.name`, `row.id` as the key, and `kind` to pick out Per Diem. Long names wrap (`break-words`, `min-w-0`) in the report and truncate in the desktop bars.
- [ ] **Step 6: Clean up.** Delete `REIMBURSABLE_CATEGORIES`, `EXPENSE_CATEGORIES`, `ExpenseCategory`, `CATEGORY_LABELS`, `CATEGORY_ICONS`, `PER_DIEM` and `isReimbursable`, along with any test of them. Update the README's "How the money works" and "Limits".
- [ ] **Step 7:** `pnpm test && pnpm lint && pnpm typecheck && pnpm build`. Expected: all pass.
- [ ] **Step 8: Check in a browser** on a Neon development branch with 0008 applied, at 375px and desktop:
  - a first trip shows the six defaults; add `食事`, rename one, remove one, and save
  - the next new trip has the same names with amounts at 0
  - an existing trip still shows "Other"; a category with expenses can be renamed but not removed
  - adding an expense requires a category
  - the 20th category disables Add
  - a 40-character name fits on the trip page, the report and its print preview
  - the demo and the landing receipt show "Phone & Data"
- [ ] **Step 9:** Commit `feat: let travellers edit their budget categories`.

---

## Pull request 2: finishing migration

Branch `chore/drop-category-enum` from the tip of pull request 1. Keep it separate: `drizzle-kit migrate` applies every pending file at once, and 0009 must not run before the new code is live.

### Task 6: Enforce and clean up

**Files:**
- Modify: `server/database/schema.ts`, `test/migrations.test.ts`
- Create: `server/database/migrations/0009_drop_category_enum.sql` and its generated snapshot

- [ ] **Step 1: Extend the test.** After 0008, imitate both versions of the code, then apply 0009:

```ts
// old code: delete and re-insert the budget rows of `full`; insert a trip with eight rows and an
//   expense; change an expense from hotel to train
// new code: insert a trip whose rows have a null category, with an expense; rename a category
// after 0009: every expense is linked within its own trip; the hotel -> train one is under 'Train Fee';
//   the rename is kept; sums per trip are unchanged
// deleting a category with an expense fails with 23503
// deleting a trip succeeds; deleting the user succeeds and leaves no trips, budgets or expenses
// a second per_diem row in one trip is refused
```

- [ ] **Step 2:** `pnpm vitest run test/migrations.test.ts`. Expected: FAIL, no 0009 file.
- [ ] **Step 3:** In `schema.ts`, remove both `category` columns and `categoryEnum`, reference `tripBudgets.id` from `expenses.categoryId` with no `onDelete` (NO ACTION), and add the unique index `trip_budgets_per_diem_idx` on `trip_id` where `kind = 'per_diem'`. Run `pnpm db:generate --name drop_category_enum`.
- [ ] **Step 4:** At the top of 0009, before the generated statements, put the Task 2 backfill unchanged, then drop the trigger and its function.
- [ ] **Step 5:** `pnpm test && pnpm lint && pnpm typecheck`. Expected: all pass.
- [ ] **Step 6:** Commit `chore: drop the fixed category list`.

### Task 7: Release

Ask the owner before **each** of steps 2 to 4. Merging may deploy automatically if Cloudflare is connected to the repository, so check that before merging anything.

This query must give the same result before and after. The version after 0008 uses `kind` in place of `category`, and joins expenses to `trip_budgets` on `category_id`:

```sql
SELECT t.id,
  (SELECT coalesce(sum(amount), 0) FROM trip_budgets b WHERE b.trip_id = t.id AND b.category <> 'per_diem') AS budget,
  (SELECT coalesce(sum(amount), 0) FROM trip_budgets b WHERE b.trip_id = t.id AND b.category = 'per_diem') AS per_diem,
  (SELECT coalesce(sum(amount_home), 0) FROM expenses e WHERE e.trip_id = t.id AND e.category <> 'per_diem') AS spent,
  (SELECT coalesce(sum(amount_home), 0) FROM expenses e WHERE e.trip_id = t.id AND e.category = 'per_diem') AS per_diem_spent
FROM trips t ORDER BY t.id;
```

- [ ] **Step 1: Rehearse** on a fresh Neon branch of production: query, 0008, query, 0009, query. Expected: three identical results.
- [ ] **Step 2:** Create a Neon backup branch, then run `pnpm db:migrate` on production from pull request 1, so only 0008 is applied.
- [ ] **Step 3:** Merge both pull requests and deploy. Pull request 2's code works before and after 0009. Pull request 1's code does not work after 0009, because it still names the old `category` columns.
- [ ] **Step 4:** Straight after, run `pnpm db:migrate` on production from pull request 2, and compare the query results.
- [ ] **Step 5:** Open an existing trip, its report and the demo on the live site.

If step 3 goes wrong, fix forward. The old code cannot read trips with custom categories, and restoring the backup loses anything entered since.
