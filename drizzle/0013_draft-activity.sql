CREATE TABLE "cms"."draft_tabs" (
	"tab" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"draft" text NOT NULL,
	"user_id" text NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cms"."items" ADD COLUMN "revised_by" text;--> statement-breakpoint
ALTER TABLE "cms"."layouts" ADD COLUMN "revised_by" text;--> statement-breakpoint
ALTER TABLE "cms"."pages" ADD COLUMN "revised_by" text;--> statement-breakpoint
ALTER TABLE "cms"."shared_blocks" ADD COLUMN "revised_by" text;--> statement-breakpoint
ALTER TABLE "cms"."draft_tabs" ADD CONSTRAINT "draft_tabs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "cms"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."items" ADD CONSTRAINT "items_revised_by_user_id_fk" FOREIGN KEY ("revised_by") REFERENCES "cms"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."layouts" ADD CONSTRAINT "layouts_revised_by_user_id_fk" FOREIGN KEY ("revised_by") REFERENCES "cms"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."pages" ADD CONSTRAINT "pages_revised_by_user_id_fk" FOREIGN KEY ("revised_by") REFERENCES "cms"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."shared_blocks" ADD CONSTRAINT "shared_blocks_revised_by_user_id_fk" FOREIGN KEY ("revised_by") REFERENCES "cms"."user"("id") ON DELETE set null ON UPDATE no action;