CREATE TABLE "player_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"base_id" text NOT NULL,
	"slot" text NOT NULL,
	"rarity" text NOT NULL,
	"item_level" integer NOT NULL,
	"quality" real NOT NULL,
	"extras" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"run_id" uuid,
	"floor" integer NOT NULL,
	"drop_index" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "player_profiles" ADD COLUMN "max_tier" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "tier" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "loadout" jsonb;--> statement-breakpoint
ALTER TABLE "player_items" ADD CONSTRAINT "player_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_items" ADD CONSTRAINT "player_items_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_items_user_id_idx" ON "player_items" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "player_items_run_drop_idx" ON "player_items" USING btree ("run_id","floor","drop_index");--> statement-breakpoint
CREATE INDEX "runs_mode_tier_score_idx" ON "runs" USING btree ("status","mode","tier","score" DESC NULLS LAST);