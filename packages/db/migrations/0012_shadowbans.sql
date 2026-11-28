ALTER TABLE "runs" ADD COLUMN "flagged" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "shadowbanned" boolean DEFAULT false NOT NULL;