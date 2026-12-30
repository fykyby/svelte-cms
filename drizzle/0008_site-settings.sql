CREATE TABLE "cms"."site_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"not_found_page" uuid,
	CONSTRAINT "site_settings_single_row" CHECK ("cms"."site_settings"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD CONSTRAINT "site_settings_not_found_page_pages_id_fk" FOREIGN KEY ("not_found_page") REFERENCES "cms"."pages"("id") ON DELETE restrict ON UPDATE no action;