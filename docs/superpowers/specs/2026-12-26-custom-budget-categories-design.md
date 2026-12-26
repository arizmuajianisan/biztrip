# Custom budget categories

Status: approved 2026-12-26. Items marked **(call)** were decided by the
author of this document, not by the product owner.

## Why

The seven reimbursable categories come from one company's business trip form and
suit the owner well. Sign-up is now open, and other people's companies name their
budgets differently. On the owner's form, "Other" is a blank line where anything
can be written, so a category you name yourself replaces it.

## Goals

- A new trip starts with six default categories: Air Ticket, Taxi & Bus, Hotel
  Bill, Train Fee, Travel Procedure Expense, Travel Insurance.
- The user can rename, remove and add categories, up to 20 per trip.
- "Other" is no longer a default.
- Someone happy with the defaults does nothing extra.

## Non-goals

An account-level category list, company-wide templates, an icon picker, manual
reordering, creating a category from inside the expense form, and moving expenses
between categories in bulk.

## Must not happen

- An expense is lost, or an existing trip's totals or settlement change.
- Editing one trip's categories affects another trip.
- Per Diem is renamed, removed or counted as reimbursable.

## Approaches considered

- **A. Categories belong to each trip (chosen by the owner).** Trips stay
  independent, so old reports are stable. Cost: names are set up per trip, which
  copying from the last trip mostly removes.
- **B. A saved list per user, copied into new trips.** Edited once, but adds a
  settings screen that new users may not find before their first trip.

## Behaviour

### Budget section (new trip, and the "Edit budgets" dialog)

```
✈  [Air Ticket          ]   − ¥0 +   🗑
🚌 [Taxi & Bus          ]   − ¥0 +   🗑
   ...
+ Add category                     6 of 20
──────────────────────────────────────────
👛 Per Diem (fixed)         − ¥0 +
```

- The limit is 20 reimbursable categories. Per Diem is extra. "Add category" is
  disabled at 20. The server enforces the limit too.
- Names are trimmed, 1 to 40 characters, and unique within the trip ignoring
  case. "Per Diem" is reserved. **(call)**
- New categories go at the end. Order is the order they were added. **(call)**
- A trip may have no reimbursable categories, only Per Diem. **(call)**
- The icon follows the name: a name matching a default (or "Other"), ignoring
  case, keeps today's icon; any other name gets a generic tag icon. Icons are not
  stored. **(call)**
- A category with expenses cannot be removed. Its remove button is disabled with
  the reason, and the server refuses with a 409. Renaming is always allowed and
  shows on existing expenses.
- Who may edit, and the freeze on closed trips, stay as they are for budgets today.
- The existing "over budget" warning names the category.

### Starting a new trip **(call: proposed to the owner alongside A)**

- Names and order are copied from the user's most recent trip, the same trip the
  form already takes its currencies from. All amounts start at 0, Per Diem too.
- A category named "Other" is not copied, so it does not linger from old trips.
- With no previous trip, the six defaults are used.
- When an admin creates a trip for someone else, the admin's own last trip is
  used, as with currencies today.

### Expense form

- Lists the trip's own categories, then Per Diem.
- Nothing is preselected on a new expense; choosing a category is required.
  Today "Other" is preselected. **(call)**

### Summary, report, demo, landing page

- They show the trip's own names, in the trip's order, with Per Diem separate as
  today. Long names must wrap or truncate cleanly on phones and in print.
- The settlement calculation does not change.
- The demo's "Other" category becomes "Phone & Data" with the same amounts, which
  also shows that names are customisable. The landing receipt uses the same data.

## Data

- `trip_budgets` rows become the trip's categories. Add `kind` (`reimbursable` or
  `per_diem`), `name` and `position`. Each trip has exactly one `per_diem` row.
- `expenses` gets `category_id`, referencing `trip_budgets.id`. Use
  `ON DELETE NO ACTION`: it blocks removing a category in use, but still lets
  deleting a trip cascade to both tables, which `RESTRICT` may not.
- The server must check that an expense's category belongs to the same trip.
- Editing budgets must update rows in place. Today it deletes and re-inserts them,
  which would break the link to expenses. The request carries the full list, with
  an `id` on existing categories and none on new ones. All checks run before the
  first write, and the writes go in one Neon `db.batch`, which is atomic.

### Existing trips

- Backfill names, kinds and positions from today's labels and order, then link
  every expense to its trip's matching row.
- Before linking, merge any duplicate rows for one trip and category by summing
  their amounts, and create any missing row that an expense or Per Diem needs.
- Every existing trip keeps its categories exactly as they are, including "Other",
  even when it is empty (owner's decision). Nothing is removed automatically.
- The edit screen is the same for all trips, so the owner of an open existing trip
  can still rename, add or remove categories by hand. **(call)**

### Release order

Run all three back to back in a quiet moment **(call)**. In between, old and new
code briefly see each other's rows, so a page may show incomplete figures until
step 3 finishes; nothing is lost.

1. An additive migration: new columns, backfill, old `category` columns nullable.
   No foreign key yet, because the old code still deletes and re-inserts budget
   rows and the key would make that fail.
2. Deploy the new code, in a version that no longer mentions the old columns, so it
   works both before and after step 3.
3. A second migration: repeat the backfill for rows the old code wrote, re-link
   expenses whose `category_id` is empty or points to a missing row using their
   old `category`, then add the foreign key, make the new columns required, and
   drop the old columns and enum.

Rolling back to the old code is not clean after step 2, because custom categories
have no old `category` value. Take a Neon branch as a backup before step 1.

Existing totals must be compared before and after on a copy of the database (a
Neon branch) before touching production. Each production step needs the owner's
go-ahead.

## Testing

Unit tests for the summary and report with custom names; name, limit and
uniqueness rules; seeding a new trip from the last one or the defaults; and
working out which categories to add, change or remove. By hand: add, rename and
remove on a new and an existing trip, at phone width and in the printed report.

## Left to the builder

File layout, exact API field names, error wording, and component structure. Update
the README's "How the money works" and "Limits" sections to match.
