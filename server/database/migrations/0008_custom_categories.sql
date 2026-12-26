CREATE TYPE "public"."category_kind" AS ENUM('reimbursable', 'per_diem');--> statement-breakpoint
ALTER TABLE "expenses" ALTER COLUMN "category" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "trip_budgets" ALTER COLUMN "category" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "trip_budgets" ADD COLUMN "kind" "category_kind";--> statement-breakpoint
ALTER TABLE "trip_budgets" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "trip_budgets" ADD COLUMN "position" integer;--> statement-breakpoint
CREATE INDEX "expenses_category_id_idx" ON "expenses" USING btree ("category_id");--> statement-breakpoint
-- Merge duplicate rows into one.
UPDATE trip_budgets b SET amount = r.total FROM (
  SELECT id, count(*) OVER p AS n, sum(amount) OVER p AS total,
    row_number() OVER (PARTITION BY trip_id, category ORDER BY kind NULLS LAST, id) AS rn
  FROM trip_budgets WHERE category IS NOT NULL
  WINDOW p AS (PARTITION BY trip_id, category)
) r WHERE b.id = r.id AND r.rn = 1 AND r.n > 1;--> statement-breakpoint
DELETE FROM trip_budgets b USING (
  SELECT id, row_number() OVER (PARTITION BY trip_id, category ORDER BY kind NULLS LAST, id) AS rn
  FROM trip_budgets WHERE category IS NOT NULL
) r WHERE b.id = r.id AND r.rn > 1;--> statement-breakpoint
-- Rows that an unlinked expense or Per Diem needs.
INSERT INTO trip_budgets (trip_id, category, amount)
SELECT DISTINCT e.trip_id, e.category, 0 FROM expenses e
WHERE e.category IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM trip_budgets x WHERE x.id = e.category_id)
  AND NOT EXISTS (SELECT 1 FROM trip_budgets b WHERE b.trip_id = e.trip_id AND b.category = e.category);--> statement-breakpoint
INSERT INTO trip_budgets (trip_id, category, amount)
SELECT t.id, 'per_diem', 0 FROM trips t
WHERE NOT EXISTS (SELECT 1 FROM trip_budgets b
  WHERE b.trip_id = t.id AND (b.kind = 'per_diem' OR b.category = 'per_diem'));--> statement-breakpoint
UPDATE trip_budgets SET
  kind = (CASE WHEN category = 'per_diem' THEN 'per_diem' ELSE 'reimbursable' END)::category_kind,
  name = CASE category
    WHEN 'air_ticket' THEN 'Air Ticket' WHEN 'taxi_bus' THEN 'Taxi & Bus'
    WHEN 'hotel' THEN 'Hotel Bill' WHEN 'train' THEN 'Train Fee'
    WHEN 'travel_procedure' THEN 'Travel Procedure Expense'
    WHEN 'travel_insurance' THEN 'Travel Insurance'
    WHEN 'other' THEN 'Other' ELSE 'Per Diem' END,
  position = array_position(enum_range(NULL::expense_category), category) - 1
WHERE kind IS NULL AND category IS NOT NULL;--> statement-breakpoint
UPDATE expenses e SET category_id = b.id FROM trip_budgets b
WHERE b.trip_id = e.trip_id AND b.category = e.category
  AND NOT EXISTS (SELECT 1 FROM trip_budgets x WHERE x.id = e.category_id);--> statement-breakpoint
-- Until 0009, an edit by the old code must not keep a link to the previous category.
CREATE FUNCTION clear_expense_category_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.category_id := NULL; RETURN NEW; END $$;--> statement-breakpoint
CREATE TRIGGER expenses_clear_category_id BEFORE UPDATE OF category ON expenses
FOR EACH ROW WHEN (NEW.category IS DISTINCT FROM OLD.category)
EXECUTE FUNCTION clear_expense_category_id();
