CREATE TABLE "room_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"nickname" text NOT NULL,
	"token_hash" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_members_nickname_length" CHECK (char_length("room_members"."nickname") between 1 and 30)
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"timer_mode" text DEFAULT 'focus' NOT NULL,
	"timer_status" text DEFAULT 'idle' NOT NULL,
	"timer_remaining_ms" integer NOT NULL,
	"timer_ends_at" timestamp with time zone,
	"join_before" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rooms_code_format" CHECK ("rooms"."code" ~ '^[0-9]{6}$'),
	CONSTRAINT "rooms_timer_mode_valid" CHECK ("rooms"."timer_mode" in ('focus', 'break')),
	CONSTRAINT "rooms_timer_status_valid" CHECK ("rooms"."timer_status" in ('idle', 'running', 'paused'))
);
--> statement-breakpoint
ALTER TABLE "room_members" ADD CONSTRAINT "room_members_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_members_room_idx" ON "room_members" USING btree ("room_id");--> statement-breakpoint
CREATE UNIQUE INDEX "room_members_token_unique" ON "room_members" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "rooms_code_unique" ON "rooms" USING btree ("code");