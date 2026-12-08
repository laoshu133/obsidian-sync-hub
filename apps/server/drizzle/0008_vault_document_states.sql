CREATE TABLE "vault_document_states" (
	"vault_id" uuid NOT NULL,
	"path" text NOT NULL,
	"loro_snapshot" text NOT NULL,
	"pending_updates" text,
	"first_text_payload" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vault_document_states_vault_id_path_pk" PRIMARY KEY("vault_id","path")
);
--> statement-breakpoint
ALTER TABLE "vault_document_states" ADD CONSTRAINT "vault_document_states_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "snapshots_vault_created_at" ON "snapshots" USING btree ("vault_id","created_at");--> statement-breakpoint
CREATE INDEX "sync_events_vault_path_cursor" ON "sync_events" USING btree ("vault_id","path","cursor");--> statement-breakpoint
CREATE INDEX "sync_events_vault_rename_source_cursor" ON "sync_events" USING btree ("vault_id","old_path","cursor") WHERE "sync_events"."operation" = 'rename';