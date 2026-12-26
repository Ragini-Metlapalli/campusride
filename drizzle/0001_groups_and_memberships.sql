CREATE TYPE "public"."trip_direction" AS ENUM('from_campus', 'to_campus');--> statement-breakpoint
CREATE TABLE "groups" (
	"id" text PRIMARY KEY NOT NULL,
	"organiser_id" text NOT NULL,
	"direction" "trip_direction" NOT NULL,
	"place_name" text NOT NULL,
	"place_latitude" double precision NOT NULL,
	"place_longitude" double precision NOT NULL,
	"campus_latitude" double precision NOT NULL,
	"campus_longitude" double precision NOT NULL,
	"departs_at" timestamp with time zone NOT NULL,
	"seats" smallint NOT NULL,
	"fare" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "memberships_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"group_id" text NOT NULL,
	"user_id" text NOT NULL,
	"direction" "trip_direction" NOT NULL,
	"area" "circle" NOT NULL,
	"period" "tstzrange" NOT NULL,
	"finished" boolean DEFAULT false NOT NULL,
	CONSTRAINT "one_membership_per_group" UNIQUE("group_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_organiser_id_users_id_fk" FOREIGN KEY ("organiser_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "groups_departs_at_idx" ON "groups" USING btree ("departs_at");--> statement-breakpoint
CREATE INDEX "memberships_user_id_idx" ON "memberships" USING btree ("user_id");