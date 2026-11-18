ALTER TABLE "sync_events" DROP CONSTRAINT "sync_events_pkey";--> statement-breakpoint
ALTER TABLE "sync_events" ADD CONSTRAINT "sync_events_vault_name_cursor_pk" PRIMARY KEY("vault_name","cursor");--> statement-breakpoint
DROP INDEX "sync_vault_cursor";
