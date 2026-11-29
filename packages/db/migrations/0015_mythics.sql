CREATE TABLE "mythic_copies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mythic_id" text NOT NULL,
	"serial" integer NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"user_id" uuid,
	"run_id" uuid,
	"floor" integer,
	"drop_key" text,
	"item" jsonb,
	"drop_index" integer,
	"reserved_until" timestamp with time zone,
	"grant_at" timestamp with time zone,
	"player_item_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mythic_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mythic_id" text NOT NULL,
	"serial" integer NOT NULL,
	"kind" text NOT NULL,
	"user_id" uuid,
	"run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "player_items" ADD COLUMN "mythic_serial" integer;--> statement-breakpoint
ALTER TABLE "mythic_copies" ADD CONSTRAINT "mythic_copies_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mythic_copies" ADD CONSTRAINT "mythic_copies_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mythic_copies" ADD CONSTRAINT "mythic_copies_player_item_id_player_items_id_fk" FOREIGN KEY ("player_item_id") REFERENCES "public"."player_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mythic_events" ADD CONSTRAINT "mythic_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mythic_events" ADD CONSTRAINT "mythic_events_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mythic_copies_serial_idx" ON "mythic_copies" USING btree ("mythic_id","serial");--> statement-breakpoint
CREATE UNIQUE INDEX "mythic_copies_drop_idx" ON "mythic_copies" USING btree ("run_id","floor","drop_key");--> statement-breakpoint
CREATE INDEX "mythic_copies_user_idx" ON "mythic_copies" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "mythic_events_created_idx" ON "mythic_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "mythic_events_copy_idx" ON "mythic_events" USING btree ("mythic_id","serial");