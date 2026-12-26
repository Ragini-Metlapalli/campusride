CREATE TYPE "public"."group_status" AS ENUM('active', 'cancelled', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."way_out" AS ENUM('left', 'removed', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'left';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'took_over';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'organiser_left';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'cancelled';--> statement-breakpoint
CREATE TABLE "former_members" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "former_members_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"group_id" text NOT NULL,
	"user_id" text NOT NULL,
	"how" "way_out" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "status" "group_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
-- Until now, whoever started a group was always its organiser. Without this step, a database that has groups would refuse the column.
ALTER TABLE "groups" ADD COLUMN "started_by" text;--> statement-breakpoint
UPDATE "groups" SET "started_by" = "organiser_id";--> statement-breakpoint
ALTER TABLE "groups" ALTER COLUMN "started_by" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "former_members" ADD CONSTRAINT "former_members_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "former_members" ADD CONSTRAINT "former_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "former_members_group_id_idx" ON "former_members" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "former_members_user_id_idx" ON "former_members" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;