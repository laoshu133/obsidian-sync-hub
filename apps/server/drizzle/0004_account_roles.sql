CREATE TYPE "public"."account_role" AS ENUM('guest', 'user', 'admin');--> statement-breakpoint
CREATE TABLE "role_changes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "role_changes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"actor" text NOT NULL,
	"username" text NOT NULL,
	"previous_role" "account_role" NOT NULL,
	"new_role" "account_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_setup" (
	"singleton" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"initialized" boolean DEFAULT false NOT NULL,
	CONSTRAINT "site_setup_singleton" CHECK ("site_setup"."singleton")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "account_role" DEFAULT 'guest' NOT NULL;
--> statement-breakpoint
UPDATE "users" SET "role" = 'user';
--> statement-breakpoint
INSERT INTO "site_setup" DEFAULT VALUES;
