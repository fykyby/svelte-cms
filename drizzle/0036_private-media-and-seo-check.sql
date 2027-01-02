-- Every role could do this until now. Admins can change it.
UPDATE "cms"."roles" SET "permissions" = "permissions" || '["private-media.view", "seo-check.view"]'::jsonb;
