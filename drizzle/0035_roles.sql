CREATE TABLE "cms"."roles" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"permissions" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_name_unique" UNIQUE("name")
);
--> statement-breakpoint
-- What editors could do until now. Admins can change it.
INSERT INTO "cms"."roles" ("id", "name", "permissions") VALUES ('editor', 'Editor', '["collections/*.delete", "collections/*.edit", "collections/*.publish", "collections/*.view", "layouts.edit", "layouts.publish", "media.delete", "media.edit", "media.publish", "pages.delete", "pages.edit", "pages.publish", "redirects.edit", "search-performance.view", "shared-blocks.delete", "shared-blocks.edit", "shared-blocks.publish", "uploads.delete", "uploads.view"]');
