CREATE TYPE "public"."admin_session_state" AS ENUM('mfa_enrollment_required', 'mfa_required', 'active');--> statement-breakpoint
CREATE TYPE "public"."admin_user_status" AS ENUM('pending', 'active', 'suspended', 'disabled');--> statement-breakpoint
CREATE TABLE "admin_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"permission_key" varchar(128) NOT NULL,
	"resource" varchar(64) NOT NULL,
	"action" varchar(64) NOT NULL,
	"description" text NOT NULL,
	"is_system_managed" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_key" varchar(64) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text NOT NULL,
	"is_system_managed" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"token_hash" char(64) NOT NULL,
	"state" "admin_session_state" DEFAULT 'active' NOT NULL,
	"mfa_verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"idle_expires_at" timestamp with time zone NOT NULL,
	"absolute_expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_reason" varchar(120),
	"user_agent_summary" varchar(160)
);
--> statement-breakpoint
CREATE TABLE "admin_user_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firebase_uid" varchar(128) NOT NULL,
	"email" varchar(320) NOT NULL,
	"display_name" varchar(160),
	"status" "admin_user_status" DEFAULT 'pending' NOT NULL,
	"mfa_enrolled" boolean DEFAULT false NOT NULL,
	"mfa_secret_encrypted" text,
	"mfa_pending_secret_encrypted" text,
	"mfa_enrolled_at" timestamp with time zone,
	"mfa_recovery_code_hashes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_initial_owner_bootstrap" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_role_id_admin_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."admin_roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_permission_id_admin_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."admin_permissions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_user_roles" ADD CONSTRAINT "admin_user_roles_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_user_roles" ADD CONSTRAINT "admin_user_roles_role_id_admin_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."admin_roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admin_permissions_permission_key_uidx" ON "admin_permissions" USING btree ("permission_key");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_permissions_resource_action_uidx" ON "admin_permissions" USING btree ("resource","action");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_role_permissions_role_permission_uidx" ON "admin_role_permissions" USING btree ("role_id","permission_id");--> statement-breakpoint
CREATE INDEX "admin_role_permissions_role_id_idx" ON "admin_role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "admin_role_permissions_permission_id_idx" ON "admin_role_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_roles_role_key_uidx" ON "admin_roles" USING btree ("role_key");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_sessions_token_hash_uidx" ON "admin_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "admin_sessions_admin_user_id_idx" ON "admin_sessions" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX "admin_sessions_user_active_idx" ON "admin_sessions" USING btree ("admin_user_id","revoked_at");--> statement-breakpoint
CREATE INDEX "admin_sessions_idle_expires_at_idx" ON "admin_sessions" USING btree ("idle_expires_at");--> statement-breakpoint
CREATE INDEX "admin_sessions_absolute_expires_at_idx" ON "admin_sessions" USING btree ("absolute_expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_user_roles_user_role_uidx" ON "admin_user_roles" USING btree ("admin_user_id","role_id");--> statement-breakpoint
CREATE INDEX "admin_user_roles_admin_user_id_idx" ON "admin_user_roles" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX "admin_user_roles_role_id_idx" ON "admin_user_roles" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_users_firebase_uid_uidx" ON "admin_users" USING btree ("firebase_uid");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_users_email_uidx" ON "admin_users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "admin_users_status_idx" ON "admin_users" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_users_single_initial_owner_bootstrap_uidx" ON "admin_users" USING btree ("is_initial_owner_bootstrap") WHERE "admin_users"."is_initial_owner_bootstrap" = true;