ALTER TABLE "cms"."media" ADD COLUMN "private" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."media" ADD COLUMN "owner" text;--> statement-breakpoint
ALTER TABLE "cms"."media" ADD CONSTRAINT "media_owner_user_id_fk" FOREIGN KEY ("owner") REFERENCES "cms"."user"("id") ON DELETE set null ON UPDATE no action;