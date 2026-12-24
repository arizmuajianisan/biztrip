ALTER TABLE "expenses" ALTER COLUMN "fx_rate_to_home" SET DATA TYPE numeric(24, 12);--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "temporary_payment_fx_rate_to_home" SET DATA TYPE numeric(24, 12);--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "temporary_payment_fx_rate_to_home" SET DEFAULT 1;--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "additional_payment_fx_rate_to_home" SET DATA TYPE numeric(24, 12);--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "additional_payment_fx_rate_to_home" SET DEFAULT 1;