CREATE TABLE "vault_trash_dismissals" (
	"vault_name" text NOT NULL,
	"event_id" text NOT NULL,
	CONSTRAINT "vault_trash_dismissals_vault_name_event_id_pk" PRIMARY KEY("vault_name","event_id")
);
--> statement-breakpoint
CREATE TABLE "vault_shortcuts" (
	"vault_name" text NOT NULL,
	"kind" text NOT NULL,
	"id" text NOT NULL,
	"path" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vault_shortcuts_vault_name_kind_id_pk" PRIMARY KEY("vault_name","kind","id")
);
--> statement-breakpoint
ALTER TABLE "vault_trash_dismissals" ADD CONSTRAINT "vault_trash_dismissals_vault_name_vaults_full_name_fk" FOREIGN KEY ("vault_name") REFERENCES "public"."vaults"("full_name") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vault_shortcuts" ADD CONSTRAINT "vault_shortcuts_vault_name_vaults_full_name_fk" FOREIGN KEY ("vault_name") REFERENCES "public"."vaults"("full_name") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vault_shortcuts_path" ON "vault_shortcuts" USING btree ("vault_name","path");