CREATE TABLE "cms"."items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection" text NOT NULL,
	"slug" text NOT NULL,
	"draft" jsonb NOT NULL,
	"published" jsonb,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "items_collection_slug_unique" UNIQUE("collection","slug")
);
--> statement-breakpoint
ALTER TABLE "cms"."pages" ADD COLUMN "collection" text;--> statement-breakpoint
ALTER TABLE "cms"."pages" ADD CONSTRAINT "pages_collection_unique" UNIQUE("collection");