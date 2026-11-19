ALTER TABLE vaults ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();
--> statement-breakpoint
ALTER TABLE "api_keys" DROP CONSTRAINT "api_keys_vault_name_vaults_full_name_fk";
--> statement-breakpoint
ALTER TABLE "snapshots" DROP CONSTRAINT "snapshots_vault_name_vaults_full_name_fk";
--> statement-breakpoint
ALTER TABLE "sync_events" DROP CONSTRAINT "sync_events_vault_name_vaults_full_name_fk";
--> statement-breakpoint
ALTER TABLE "vault_trash_dismissals" DROP CONSTRAINT "vault_trash_dismissals_vault_name_vaults_full_name_fk";
--> statement-breakpoint
ALTER TABLE "vault_shortcuts" DROP CONSTRAINT "vault_shortcuts_vault_name_vaults_full_name_fk";
--> statement-breakpoint
ALTER TABLE vaults DROP CONSTRAINT vaults_pkey;
--> statement-breakpoint
ALTER TABLE vaults ADD CONSTRAINT vaults_pkey PRIMARY KEY (id);
--> statement-breakpoint
CREATE TABLE "api_key_vaults" (
	"key_prefix" text NOT NULL,
	"vault_id" uuid NOT NULL,
	CONSTRAINT "api_key_vaults_key_prefix_vault_id_pk" PRIMARY KEY("key_prefix","vault_id")
);
--> statement-breakpoint
-- Backfill each reference before dropping the previous Vault name.
CREATE FUNCTION pg_temp.vault_uuid(legacy_name text) RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT id FROM public.vaults WHERE full_name = legacy_name
$$;
--> statement-breakpoint
ALTER TABLE snapshots ALTER COLUMN vault_name TYPE uuid USING pg_temp.vault_uuid(vault_name);
--> statement-breakpoint
ALTER TABLE snapshots RENAME COLUMN vault_name TO vault_id;
--> statement-breakpoint
ALTER TABLE snapshots RENAME CONSTRAINT snapshots_vault_name_version_pk TO snapshots_vault_id_version_pk;
--> statement-breakpoint
ALTER TABLE sync_events ALTER COLUMN vault_name TYPE uuid USING pg_temp.vault_uuid(vault_name);
--> statement-breakpoint
ALTER TABLE sync_events RENAME COLUMN vault_name TO vault_id;
--> statement-breakpoint
ALTER TABLE sync_events RENAME CONSTRAINT sync_events_vault_name_cursor_pk TO sync_events_vault_id_cursor_pk;
--> statement-breakpoint
ALTER TABLE vault_trash_dismissals ALTER COLUMN vault_name TYPE uuid USING pg_temp.vault_uuid(vault_name);
--> statement-breakpoint
ALTER TABLE vault_trash_dismissals RENAME COLUMN vault_name TO vault_id;
--> statement-breakpoint
ALTER TABLE vault_trash_dismissals RENAME CONSTRAINT vault_trash_dismissals_vault_name_event_id_pk TO vault_trash_dismissals_vault_id_event_id_pk;
--> statement-breakpoint
ALTER TABLE vault_shortcuts ALTER COLUMN vault_name TYPE uuid USING pg_temp.vault_uuid(vault_name);
--> statement-breakpoint
ALTER TABLE vault_shortcuts RENAME COLUMN vault_name TO vault_id;
--> statement-breakpoint
ALTER TABLE vault_shortcuts RENAME CONSTRAINT vault_shortcuts_vault_name_kind_id_pk TO vault_shortcuts_vault_id_kind_id_pk;
--> statement-breakpoint
ALTER TABLE "api_key_vaults" ADD CONSTRAINT "api_key_vaults_key_prefix_api_keys_prefix_fk" FOREIGN KEY ("key_prefix") REFERENCES "public"."api_keys"("prefix") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "api_key_vaults" ADD CONSTRAINT "api_key_vaults_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "api_key_vaults_vault" ON "api_key_vaults" USING btree ("vault_id");
--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sync_events" ADD CONSTRAINT "sync_events_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "vault_trash_dismissals" ADD CONSTRAINT "vault_trash_dismissals_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "vault_shortcuts" ADD CONSTRAINT "vault_shortcuts_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "vault_owner_name" ON "vaults" USING btree ("owner_username","name");
--> statement-breakpoint
INSERT INTO api_key_vaults (key_prefix, vault_id)
SELECT api_keys.prefix, vaults.id
FROM api_keys JOIN vaults ON vaults.full_name = api_keys.vault_name;
--> statement-breakpoint
ALTER TABLE api_keys DROP COLUMN vault_name;
--> statement-breakpoint
DROP FUNCTION pg_temp.vault_uuid(text);
--> statement-breakpoint
ALTER TABLE vaults DROP COLUMN full_name;
