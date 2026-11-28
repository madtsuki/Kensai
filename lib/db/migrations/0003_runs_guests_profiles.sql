CREATE TABLE "player_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"souls" integer DEFAULT 0 NOT NULL,
	"unlocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"stats_totals" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"seed" text NOT NULL,
	"mode" text DEFAULT 'standard' NOT NULL,
	"board_date" date,
	"hero_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"status" text DEFAULT 'active' NOT NULL,
	"result" jsonb,
	"score" integer DEFAULT 0 NOT NULL,
	"souls_earned" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_email_unique";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "display_name" text;--> statement-breakpoint
-- Backfill: existing accounts show their name, or the part of the email before @.
UPDATE "users" SET "display_name" = COALESCE(NULLIF("name", ''), split_part("email", '@', 1), 'Player');--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "display_name" SET NOT NULL;--> statement-breakpoint
UPDATE "users" SET "email" = lower("email") WHERE "email" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_guest" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "player_profiles" ADD CONSTRAINT "player_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "runs_user_id_idx" ON "runs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "runs_status_score_idx" ON "runs" USING btree ("status","score" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_idx" ON "users" USING btree (lower("email"));--> statement-breakpoint
-- Carry submitted scores over as legacy runs so leaderboards keep their history.
INSERT INTO "runs" ("user_id", "seed", "mode", "hero_id", "started_at", "ended_at", "status", "score")
SELECT s."user_id"::uuid, 'legacy', 'standard', 'NinjaDark', s."created_at", s."created_at", 'submitted', s."score"
FROM "scores" s
WHERE s."user_id" ~ '^[0-9a-fA-F-]{36}$' AND EXISTS (SELECT 1 FROM "users" u WHERE u."id"::text = s."user_id");
