ALTER TABLE "message" ADD COLUMN "audio" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "reciter" text DEFAULT 'ar.alafasy' NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "place_name" text;