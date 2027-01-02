ALTER TABLE "cms"."media" ADD COLUMN "access" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
UPDATE "cms"."media" SET "access" = 'private' WHERE "private";--> statement-breakpoint
-- The update has set off a deferred trigger, and the table can only be altered once it ran.
SET CONSTRAINTS ALL IMMEDIATE;--> statement-breakpoint
ALTER TABLE "cms"."media" DROP COLUMN "private";
