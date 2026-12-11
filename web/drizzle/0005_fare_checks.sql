CREATE TABLE "fare_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origin" text NOT NULL,
	"destination" text NOT NULL,
	"depart_date" date NOT NULL,
	"return_date" date NOT NULL,
	"window_label" text NOT NULL,
	"status" text NOT NULL,
	"price_inr" integer,
	"airline" text,
	"stops" integer,
	"price_level" text,
	"typical_low" integer,
	"typical_high" integer,
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"google_flights_url" text,
	"error" text,
	"source" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fare_alerts" ADD COLUMN "status" text DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE "fare_alerts" ADD COLUMN "note" text;--> statement-breakpoint
CREATE INDEX "fare_checks_route_idx" ON "fare_checks" USING btree ("origin","destination","depart_date","return_date");--> statement-breakpoint
CREATE INDEX "fare_checks_checked_idx" ON "fare_checks" USING btree ("checked_at");