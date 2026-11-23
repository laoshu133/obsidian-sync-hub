CREATE TABLE "vault_obsidian_configs" (
	"vault_id" uuid NOT NULL,
	"file" text NOT NULL,
	"content" jsonb,
	"modified_at" bigint NOT NULL,
	CONSTRAINT "vault_obsidian_configs_vault_id_file_pk" PRIMARY KEY("vault_id","file")
);
--> statement-breakpoint
ALTER TABLE "vault_obsidian_configs" ADD CONSTRAINT "vault_obsidian_configs_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;