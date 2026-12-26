CREATE TYPE "public"."booking_status" AS ENUM('not_booked', 'booking', 'booked');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'booking';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'booked';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'booking_stopped';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'closed';--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "booking" "booking_status" DEFAULT 'not_booked' NOT NULL;