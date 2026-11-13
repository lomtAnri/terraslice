CREATE TABLE "export_uploads" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"project_id" uuid,
	"name" text NOT NULL,
	"file_name" text NOT NULL,
	"kind" text NOT NULL,
	"formats" text[] NOT NULL,
	"ext" text NOT NULL,
	"mime" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"object_key" text NOT NULL,
	"upload_id" text,
	"part_size" integer NOT NULL,
	"parts" integer NOT NULL,
	"note" text,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"project_id" uuid,
	"name" text NOT NULL,
	"file_name" text NOT NULL,
	"kind" text NOT NULL,
	"formats" text[] NOT NULL,
	"ext" text NOT NULL,
	"mime" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"object_key" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "export_uploads" ADD CONSTRAINT "export_uploads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_uploads" ADD CONSTRAINT "export_uploads_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_exports" ADD CONSTRAINT "saved_exports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_exports" ADD CONSTRAINT "saved_exports_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "export_uploads_user_idx" ON "export_uploads" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "export_uploads_expires_idx" ON "export_uploads" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "saved_exports_user_idx" ON "saved_exports" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "saved_exports_project_idx" ON "saved_exports" USING btree ("project_id");