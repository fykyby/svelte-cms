ALTER TABLE "cms"."redirects" ALTER COLUMN "to" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cms"."media" ADD COLUMN "decorative" boolean DEFAULT false NOT NULL;