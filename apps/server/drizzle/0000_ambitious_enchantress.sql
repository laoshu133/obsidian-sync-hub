CREATE TABLE "api_keys" (
	"prefix" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"vault_name" text NOT NULL,
	"expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blobs" (
	"hash" text PRIMARY KEY NOT NULL,
	"content" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snapshots" (
	"vault_name" text NOT NULL,
	"version" text NOT NULL,
	"path" text NOT NULL,
	"content" text,
	"blob_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "snapshots_vault_name_version_pk" PRIMARY KEY("vault_name","version")
);
--> statement-breakpoint
CREATE TABLE "sync_events" (
	"cursor" bigint PRIMARY KEY NOT NULL,
	"vault_name" text NOT NULL,
	"event_id" text NOT NULL,
	"device_id" text NOT NULL,
	"operation" text NOT NULL,
	"path" text NOT NULL,
	"old_path" text,
	"kind" text,
	"payload" text,
	"size" integer,
	"mtime" bigint,
	"initialize" integer DEFAULT 0 NOT NULL,
	"sequence" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"username" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "vaults" (
	"full_name" text PRIMARY KEY NOT NULL,
	"owner_username" text NOT NULL,
	"name" text NOT NULL,
	"next_cursor" bigint DEFAULT 1 NOT NULL,
	"retention_days" integer DEFAULT 30 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_vault_name_vaults_full_name_fk" FOREIGN KEY ("vault_name") REFERENCES "public"."vaults"("full_name") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_vault_name_vaults_full_name_fk" FOREIGN KEY ("vault_name") REFERENCES "public"."vaults"("full_name") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_events" ADD CONSTRAINT "sync_events_vault_name_vaults_full_name_fk" FOREIGN KEY ("vault_name") REFERENCES "public"."vaults"("full_name") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vaults" ADD CONSTRAINT "vaults_owner_username_users_username_fk" FOREIGN KEY ("owner_username") REFERENCES "public"."users"("username") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "snapshot_vault_path" ON "snapshots" USING btree ("vault_name","path");--> statement-breakpoint
CREATE UNIQUE INDEX "sync_event_id" ON "sync_events" USING btree ("vault_name","event_id");--> statement-breakpoint
CREATE INDEX "sync_vault_cursor" ON "sync_events" USING btree ("vault_name","cursor");