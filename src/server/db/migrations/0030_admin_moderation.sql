ALTER TABLE "messages" ADD COLUMN "hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ratings" ADD COLUMN "hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "resolution" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "ck_reports_resolution" CHECK ("reports"."resolution" in ('hidden', 'suspended'));--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "ck_reports_resolution_when_resolved" CHECK (("reports"."status" = 'resolved') = ("reports"."resolution" is not null));