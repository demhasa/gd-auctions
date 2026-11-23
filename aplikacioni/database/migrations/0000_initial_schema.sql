CREATE TABLE "auctions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"seller_company_id" uuid NOT NULL,
	"starting_price" numeric(12, 2) NOT NULL,
	"reserve_price" numeric(12, 2),
	"min_increment" numeric(12, 2) NOT NULL,
	"buy_now_price" numeric(12, 2),
	"current_price" numeric(12, 2),
	"current_bid_id" uuid,
	"leading_company_id" uuid,
	"bid_count" integer DEFAULT 0 NOT NULL,
	"bidder_count" integer DEFAULT 0 NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"original_ends_at" timestamp with time zone NOT NULL,
	"extension_count" integer DEFAULT 0 NOT NULL,
	"anti_snipe_enabled" boolean DEFAULT true NOT NULL,
	"anti_snipe_window_sec" integer DEFAULT 120 NOT NULL,
	"anti_snipe_extension_sec" integer DEFAULT 120 NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"outcome" text,
	"closed_at" timestamp with time zone,
	"winning_bid_id" uuid,
	"seller_decision" text,
	"seller_decided_at" timestamp with time zone,
	"ending_soon_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auctions_status_check" CHECK (status in ('ACTIVE', 'CLOSED', 'CANCELLED')),
	CONSTRAINT "auctions_outcome_check" CHECK ("auctions"."outcome" is null or outcome in ('RESERVE_MET', 'RESERVE_NOT_MET', 'NO_BIDS', 'BUY_NOW')),
	CONSTRAINT "auctions_decision_check" CHECK ("auctions"."seller_decision" is null or seller_decision in ('PENDING', 'ACCEPTED', 'DECLINED')),
	CONSTRAINT "auctions_starting_price_check" CHECK ("auctions"."starting_price" > 0),
	CONSTRAINT "auctions_increment_check" CHECK ("auctions"."min_increment" > 0),
	CONSTRAINT "auctions_reserve_check" CHECK ("auctions"."reserve_price" is null or "auctions"."reserve_price" >= "auctions"."starting_price"),
	CONSTRAINT "auctions_buy_now_check" CHECK ("auctions"."buy_now_price" is null or "auctions"."buy_now_price" > "auctions"."starting_price"),
	CONSTRAINT "auctions_time_check" CHECK ("auctions"."ends_at" > "auctions"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor_user_id" uuid,
	"actor_company_id" uuid,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bid_rejections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_id" uuid,
	"company_id" uuid,
	"user_id" uuid,
	"amount" numeric(12, 2),
	"reason" text NOT NULL,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bids" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_id" uuid NOT NULL,
	"bidder_company_id" uuid NOT NULL,
	"bidder_user_id" uuid,
	"amount" numeric(12, 2) NOT NULL,
	"previous_price" numeric(12, 2),
	"is_buy_now" boolean DEFAULT false NOT NULL,
	"idempotency_key" text NOT NULL,
	"caused_extension" boolean DEFAULT false NOT NULL,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bids_amount_check" CHECK ("bids"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"legal_name" text NOT NULL,
	"trade_name" text,
	"role" text NOT NULL,
	"street" text NOT NULL,
	"postal_code" text NOT NULL,
	"city" text NOT NULL,
	"country" text DEFAULT 'DE' NOT NULL,
	"vat_id" text,
	"tax_number" text,
	"register_court" text,
	"register_number" text,
	"website" text,
	"business_email" text NOT NULL,
	"phone" text,
	"contact_person" text NOT NULL,
	"description" text,
	"logo_url" text,
	"verification_status" text DEFAULT 'UNVERIFIED' NOT NULL,
	"verified_at" timestamp with time zone,
	"contact_visibility" text DEFAULT 'AFTER_APPROVAL' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "companies_role_check" CHECK (role in ('SELLER', 'BUYER')),
	CONSTRAINT "companies_verification_check" CHECK (verification_status in ('UNVERIFIED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED', 'SUSPENDED')),
	CONSTRAINT "companies_contact_visibility_check" CHECK (contact_visibility in ('AFTER_APPROVAL', 'VERIFIED_COMPANIES', 'HIDDEN')),
	CONSTRAINT "companies_country_check" CHECK (char_length("companies"."country") = 2)
);
--> statement-breakpoint
CREATE TABLE "company_members" (
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"member_role" text DEFAULT 'MEMBER' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_members_company_id_user_id_pk" PRIMARY KEY("company_id","user_id"),
	CONSTRAINT "company_members_role_check" CHECK (member_role in ('OWNER', 'MEMBER'))
);
--> statement-breakpoint
CREATE TABLE "company_verification_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verification_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"doc_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cvd_doc_type_check" CHECK (doc_type in ('TRADE_REGISTER', 'BUSINESS_REGISTRATION', 'VAT_CERTIFICATE', 'OTHER'))
);
--> statement-breakpoint
CREATE TABLE "company_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING_REVIEW' NOT NULL,
	"submitted_by" uuid,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"snapshot" jsonb NOT NULL,
	"applicant_note" text,
	"vies_checked_at" timestamp with time zone,
	"vies_valid" boolean,
	"vies_name" text,
	"vies_address" text,
	"vies_error" text,
	"reviewer_id" uuid,
	"reviewed_at" timestamp with time zone,
	"decision_note" text,
	CONSTRAINT "company_verifications_status_check" CHECK (status in ('PENDING_REVIEW', 'APPROVED', 'REJECTED'))
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"buyer_company_id" uuid NOT NULL,
	"seller_company_id" uuid NOT NULL,
	"contact_shared_at" timestamp with time zone,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid,
	"to_email" text NOT NULL,
	"subject" text NOT NULL,
	"body_text" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"provider_id" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "email_outbox_status_check" CHECK (status in ('PENDING', 'SENT', 'FAILED', 'SKIPPED'))
);
--> statement-breakpoint
CREATE TABLE "favorites" (
	"user_id" uuid NOT NULL,
	"machinery_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "favorites_user_id_machinery_id_pk" PRIMARY KEY("user_id","machinery_id")
);
--> statement-breakpoint
CREATE TABLE "inspection_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inspection_id" uuid NOT NULL,
	"section" text NOT NULL,
	"rating" text NOT NULL,
	"notes" text,
	CONSTRAINT "inspection_items_section_check" CHECK (section in ('GENERAL', 'ENGINE', 'HYDRAULICS', 'TRANSMISSION', 'UNDERCARRIAGE', 'TIRES_TRACKS', 'BODY', 'DAMAGE', 'DEFECTS', 'MAINTENANCE', 'HOURS_EVIDENCE')),
	CONSTRAINT "inspection_items_rating_check" CHECK (rating in ('GOOD', 'FAIR', 'POOR', 'DEFECTIVE', 'NOT_CHECKED'))
);
--> statement-breakpoint
CREATE TABLE "inspection_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inspection_id" uuid NOT NULL,
	"url" text NOT NULL,
	"caption" text,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inspections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"source" text NOT NULL,
	"inspector_name" text,
	"inspector_organization" text,
	"inspector_qualification" text,
	"inspection_date" date NOT NULL,
	"overall_rating" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"hours_verified" boolean,
	"pdf_file_id" uuid,
	"platform_confirmed_at" timestamp with time zone,
	"platform_confirmed_by" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inspections_source_check" CHECK (source in ('SELLER', 'INDEPENDENT')),
	CONSTRAINT "inspections_rating_check" CHECK (overall_rating in ('GOOD', 'FAIR', 'POOR', 'DEFECTIVE', 'NOT_CHECKED')),
	CONSTRAINT "inspections_independent_requires_inspector" CHECK ("inspections"."source" = 'SELLER' or ("inspections"."inspector_name" is not null and "inspections"."inspector_organization" is not null)),
	CONSTRAINT "inspections_confirm_only_independent" CHECK ("inspections"."platform_confirmed_at" is null or "inspections"."source" = 'INDEPENDENT')
);
--> statement-breakpoint
CREATE TABLE "machinery" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_company_id" uuid NOT NULL,
	"created_by" uuid,
	"category_id" uuid NOT NULL,
	"title" text NOT NULL,
	"manufacturer" text NOT NULL,
	"model" text NOT NULL,
	"year" integer NOT NULL,
	"operating_hours" integer,
	"mileage_km" integer,
	"serial_number" text,
	"location_city" text NOT NULL,
	"location_postal_code" text,
	"country" text DEFAULT 'DE' NOT NULL,
	"condition" text NOT NULL,
	"condition_notes" text,
	"description" text DEFAULT '' NOT NULL,
	"sale_type" text NOT NULL,
	"fixed_price" numeric(12, 2),
	"price_negotiable" boolean DEFAULT false NOT NULL,
	"vat_treatment" text DEFAULT 'NET_PLUS_VAT' NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"published_at" timestamp with time zone,
	"sold_at" timestamp with time zone,
	"view_count" integer DEFAULT 0 NOT NULL,
	"removed_reason" text,
	"search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(manufacturer, '') || ' ' || coalesce(model, '')), 'A') || setweight(to_tsvector('simple', coalesce(location_city, '')), 'B') || setweight(to_tsvector('simple', coalesce(description, '')), 'C')) STORED,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "machinery_condition_check" CHECK (condition in ('VERY_GOOD', 'GOOD', 'USED', 'NEEDS_REPAIR', 'PARTS_DONOR')),
	CONSTRAINT "machinery_sale_type_check" CHECK (sale_type in ('AUCTION', 'FIXED_PRICE')),
	CONSTRAINT "machinery_status_check" CHECK (status in ('DRAFT', 'ACTIVE', 'RESERVED', 'SOLD', 'WITHDRAWN', 'REMOVED')),
	CONSTRAINT "machinery_vat_check" CHECK (vat_treatment in ('NET_PLUS_VAT', 'MARGIN_SCHEME')),
	CONSTRAINT "machinery_year_check" CHECK ("machinery"."year" between 1950 and 2100),
	CONSTRAINT "machinery_hours_check" CHECK ("machinery"."operating_hours" is null or "machinery"."operating_hours" >= 0),
	CONSTRAINT "machinery_mileage_check" CHECK ("machinery"."mileage_km" is null or "machinery"."mileage_km" >= 0),
	CONSTRAINT "machinery_fixed_price_check" CHECK ("machinery"."fixed_price" is null or "machinery"."fixed_price" > 0)
);
--> statement-breakpoint
CREATE TABLE "machinery_attributes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"key" text NOT NULL,
	"value_text" text,
	"value_number" numeric(14, 3),
	"unit" text
);
--> statement-breakpoint
CREATE TABLE "machinery_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name_en" text NOT NULL,
	"name_de" text NOT NULL,
	"usage_unit" text DEFAULT 'HOURS' NOT NULL,
	"attribute_schema" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "machinery_categories_usage_check" CHECK (usage_unit in ('HOURS', 'KILOMETERS'))
);
--> statement-breakpoint
CREATE TABLE "machinery_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"doc_type" text NOT NULL,
	"title" text NOT NULL,
	"visibility" text DEFAULT 'VERIFIED_COMPANIES' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "machinery_documents_type_check" CHECK (doc_type in ('INSPECTION_REPORT', 'SERVICE_HISTORY', 'DATASHEET', 'MANUAL', 'MAINTENANCE', 'REGISTRATION', 'OTHER')),
	CONSTRAINT "machinery_documents_visibility_check" CHECK (visibility in ('PUBLIC', 'VERIFIED_COMPANIES', 'PRIVATE'))
);
--> statement-breakpoint
CREATE TABLE "machinery_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"file_id" uuid,
	"url" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"caption" text,
	"is_main" boolean DEFAULT false NOT NULL,
	"width" integer,
	"height" integer,
	"credit" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"machinery_id" uuid NOT NULL,
	"sender_company_id" uuid,
	"sender_user_id" uuid,
	"recipient_company_id" uuid,
	"kind" text DEFAULT 'MESSAGE' NOT NULL,
	"topic" text,
	"body" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_kind_check" CHECK (kind in ('MESSAGE', 'QUESTION', 'SYSTEM')),
	CONSTRAINT "messages_body_check" CHECK (char_length("messages"."body") between 1 and 4000)
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"in_app" boolean DEFAULT true NOT NULL,
	"email" boolean DEFAULT true NOT NULL,
	CONSTRAINT "notification_preferences_user_id_type_pk" PRIMARY KEY("user_id","type")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"link" text,
	"dedupe_key" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_type_check" CHECK (type in ('NEW_BID', 'OUTBID', 'AUCTION_ENDING_SOON', 'AUCTION_EXTENDED', 'AUCTION_WON', 'AUCTION_COMPLETED', 'RESERVE_REACHED', 'RESERVE_NOT_REACHED', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'PURCHASE_REQUEST_RECEIVED', 'PURCHASE_REQUEST_ACCEPTED', 'PURCHASE_REQUEST_REJECTED', 'PURCHASE_REQUEST_INFO', 'NEW_MESSAGE', 'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'SAVED_SEARCH_MATCH', 'LISTING_SOLD', 'CONTACT_SHARED'))
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"buyer_company_id" uuid NOT NULL,
	"seller_company_id" uuid NOT NULL,
	"requested_by" uuid,
	"kind" text NOT NULL,
	"offered_price" numeric(12, 2) NOT NULL,
	"message" text,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"seller_note" text,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_requests_kind_check" CHECK (kind in ('BUY_NOW', 'OFFER')),
	CONSTRAINT "purchase_requests_status_check" CHECK (status in ('PENDING', 'INFO_REQUESTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'CANCELLED', 'COMPLETED')),
	CONSTRAINT "purchase_requests_price_check" CHECK ("purchase_requests"."offered_price" > 0)
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recently_viewed" (
	"user_id" uuid NOT NULL,
	"machinery_id" uuid NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recently_viewed_user_id_machinery_id_pk" PRIMARY KEY("user_id","machinery_id")
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_user_id" uuid,
	"reporter_company_id" uuid,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"details" text,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"resolved_by" uuid,
	"resolution_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "reports_target_check" CHECK (target_type in ('LISTING', 'COMPANY', 'MESSAGE')),
	CONSTRAINT "reports_status_check" CHECK (status in ('OPEN', 'RESOLVED', 'DISMISSED'))
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"buyer_company_id" uuid NOT NULL,
	"purchase_request_id" uuid,
	"auction_id" uuid,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"released_at" timestamp with time zone,
	CONSTRAINT "reservations_status_check" CHECK (status in ('ACTIVE', 'RELEASED', 'CONVERTED'))
);
--> statement-breakpoint
CREATE TABLE "saved_searches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"filters" jsonb NOT NULL,
	"notify" boolean DEFAULT true NOT NULL,
	"last_matched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stored_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_company_id" uuid,
	"uploaded_by" uuid,
	"purpose" text NOT NULL,
	"storage" text NOT NULL,
	"url" text,
	"data" "bytea",
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"original_name" text NOT NULL,
	"sha256" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stored_files_purpose_check" CHECK (purpose in ('LISTING_IMAGE', 'LISTING_DOCUMENT', 'INSPECTION_PDF', 'VERIFICATION_DOCUMENT', 'COMPANY_LOGO')),
	CONSTRAINT "stored_files_storage_check" CHECK (storage in ('BLOB', 'DATABASE', 'STATIC')),
	CONSTRAINT "stored_files_size_check" CHECK ("stored_files"."size_bytes" > 0 and "stored_files"."size_bytes" <= 8388608)
);
--> statement-breakpoint
CREATE TABLE "suspicious_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule" text NOT NULL,
	"severity" text NOT NULL,
	"company_id" uuid,
	"user_id" uuid,
	"entity_type" text,
	"entity_id" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dedupe_key" text NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"reviewed_by" uuid,
	"review_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "suspicious_severity_check" CHECK (severity in ('LOW', 'MEDIUM', 'HIGH')),
	CONSTRAINT "suspicious_status_check" CHECK (status in ('OPEN', 'DISMISSED', 'CONFIRMED'))
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machinery_id" uuid NOT NULL,
	"seller_company_id" uuid NOT NULL,
	"buyer_company_id" uuid NOT NULL,
	"source" text NOT NULL,
	"auction_id" uuid,
	"purchase_request_id" uuid,
	"agreed_price" numeric(12, 2) NOT NULL,
	"status" text DEFAULT 'PENDING_AGREEMENT' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "transactions_source_check" CHECK (source in ('AUCTION', 'FIXED_PRICE', 'BUY_NOW')),
	CONSTRAINT "transactions_status_check" CHECK (status in ('PENDING_AGREEMENT', 'COMPLETED', 'CANCELLED'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"full_name" text NOT NULL,
	"phone" text,
	"locale" text DEFAULT 'en' NOT NULL,
	"platform_role" text DEFAULT 'USER' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_platform_role_check" CHECK (platform_role in ('USER', 'ADMIN')),
	CONSTRAINT "users_status_check" CHECK (status in ('ACTIVE', 'SUSPENDED')),
	CONSTRAINT "users_locale_check" CHECK (locale in ('en', 'de'))
);
--> statement-breakpoint
CREATE TABLE "watched_auctions" (
	"user_id" uuid NOT NULL,
	"auction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watched_auctions_user_id_auction_id_pk" PRIMARY KEY("user_id","auction_id")
);
--> statement-breakpoint
ALTER TABLE "auctions" ADD CONSTRAINT "auctions_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auctions" ADD CONSTRAINT "auctions_seller_company_id_companies_id_fk" FOREIGN KEY ("seller_company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auctions" ADD CONSTRAINT "auctions_leading_company_id_companies_id_fk" FOREIGN KEY ("leading_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_company_id_companies_id_fk" FOREIGN KEY ("actor_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_rejections" ADD CONSTRAINT "bid_rejections_auction_id_auctions_id_fk" FOREIGN KEY ("auction_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_rejections" ADD CONSTRAINT "bid_rejections_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_rejections" ADD CONSTRAINT "bid_rejections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bids" ADD CONSTRAINT "bids_auction_id_auctions_id_fk" FOREIGN KEY ("auction_id") REFERENCES "public"."auctions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bids" ADD CONSTRAINT "bids_bidder_company_id_companies_id_fk" FOREIGN KEY ("bidder_company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bids" ADD CONSTRAINT "bids_bidder_user_id_users_id_fk" FOREIGN KEY ("bidder_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_verification_documents" ADD CONSTRAINT "company_verification_documents_verification_id_company_verifications_id_fk" FOREIGN KEY ("verification_id") REFERENCES "public"."company_verifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_verification_documents" ADD CONSTRAINT "company_verification_documents_file_id_stored_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_verifications" ADD CONSTRAINT "company_verifications_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_verifications" ADD CONSTRAINT "company_verifications_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_verifications" ADD CONSTRAINT "company_verifications_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_buyer_company_id_companies_id_fk" FOREIGN KEY ("buyer_company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_seller_company_id_companies_id_fk" FOREIGN KEY ("seller_company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_notification_id_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_items" ADD CONSTRAINT "inspection_items_inspection_id_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_photos" ADD CONSTRAINT "inspection_photos_inspection_id_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_pdf_file_id_stored_files_id_fk" FOREIGN KEY ("pdf_file_id") REFERENCES "public"."stored_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_platform_confirmed_by_users_id_fk" FOREIGN KEY ("platform_confirmed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery" ADD CONSTRAINT "machinery_seller_company_id_companies_id_fk" FOREIGN KEY ("seller_company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery" ADD CONSTRAINT "machinery_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery" ADD CONSTRAINT "machinery_category_id_machinery_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."machinery_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery_attributes" ADD CONSTRAINT "machinery_attributes_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery_documents" ADD CONSTRAINT "machinery_documents_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery_documents" ADD CONSTRAINT "machinery_documents_file_id_stored_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery_images" ADD CONSTRAINT "machinery_images_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery_images" ADD CONSTRAINT "machinery_images_file_id_stored_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_company_id_companies_id_fk" FOREIGN KEY ("sender_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_user_id_users_id_fk" FOREIGN KEY ("sender_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_recipient_company_id_companies_id_fk" FOREIGN KEY ("recipient_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_buyer_company_id_companies_id_fk" FOREIGN KEY ("buyer_company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_seller_company_id_companies_id_fk" FOREIGN KEY ("seller_company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_company_id_companies_id_fk" FOREIGN KEY ("reporter_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_buyer_company_id_companies_id_fk" FOREIGN KEY ("buyer_company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_purchase_request_id_purchase_requests_id_fk" FOREIGN KEY ("purchase_request_id") REFERENCES "public"."purchase_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_auction_id_auctions_id_fk" FOREIGN KEY ("auction_id") REFERENCES "public"."auctions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stored_files" ADD CONSTRAINT "stored_files_owner_company_id_companies_id_fk" FOREIGN KEY ("owner_company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stored_files" ADD CONSTRAINT "stored_files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suspicious_activity" ADD CONSTRAINT "suspicious_activity_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suspicious_activity" ADD CONSTRAINT "suspicious_activity_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suspicious_activity" ADD CONSTRAINT "suspicious_activity_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_machinery_id_machinery_id_fk" FOREIGN KEY ("machinery_id") REFERENCES "public"."machinery"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_seller_company_id_companies_id_fk" FOREIGN KEY ("seller_company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_buyer_company_id_companies_id_fk" FOREIGN KEY ("buyer_company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_auction_id_auctions_id_fk" FOREIGN KEY ("auction_id") REFERENCES "public"."auctions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_purchase_request_id_purchase_requests_id_fk" FOREIGN KEY ("purchase_request_id") REFERENCES "public"."purchase_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watched_auctions" ADD CONSTRAINT "watched_auctions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watched_auctions" ADD CONSTRAINT "watched_auctions_auction_id_auctions_id_fk" FOREIGN KEY ("auction_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auctions_machine_idx" ON "auctions" USING btree ("machinery_id");--> statement-breakpoint
CREATE INDEX "auctions_status_ends_idx" ON "auctions" USING btree ("status","ends_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auctions_one_active_per_machine" ON "auctions" USING btree ("machinery_id") WHERE status = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "bid_rejections_user_idx" ON "bid_rejections" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "bids_idempotency_unique" ON "bids" USING btree ("auction_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "bids_amount_unique" ON "bids" USING btree ("auction_id","amount");--> statement-breakpoint
CREATE INDEX "bids_auction_created_idx" ON "bids" USING btree ("auction_id","created_at");--> statement-breakpoint
CREATE INDEX "bids_company_idx" ON "bids" USING btree ("bidder_company_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "companies_slug_unique" ON "companies" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "companies_vat_idx" ON "companies" USING btree (upper(replace("vat_id", ' ', '')));--> statement-breakpoint
CREATE INDEX "companies_verification_idx" ON "companies" USING btree ("verification_status");--> statement-breakpoint
CREATE UNIQUE INDEX "company_members_user_unique" ON "company_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "company_verifications_company_idx" ON "company_verifications" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "company_verifications_status_idx" ON "company_verifications" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_unique" ON "conversations" USING btree ("machinery_id","buyer_company_id");--> statement-breakpoint
CREATE INDEX "conversations_seller_idx" ON "conversations" USING btree ("seller_company_id","last_message_at");--> statement-breakpoint
CREATE INDEX "conversations_buyer_idx" ON "conversations" USING btree ("buyer_company_id","last_message_at");--> statement-breakpoint
CREATE UNIQUE INDEX "inspection_items_unique" ON "inspection_items" USING btree ("inspection_id","section");--> statement-breakpoint
CREATE UNIQUE INDEX "inspections_machine_unique" ON "inspections" USING btree ("machinery_id");--> statement-breakpoint
CREATE INDEX "machinery_seller_idx" ON "machinery" USING btree ("seller_company_id");--> statement-breakpoint
CREATE INDEX "machinery_status_idx" ON "machinery" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "machinery_category_idx" ON "machinery" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "machinery_manufacturer_idx" ON "machinery" USING btree (lower("manufacturer"));--> statement-breakpoint
CREATE INDEX "machinery_search_idx" ON "machinery" USING gin ("search_vector");--> statement-breakpoint
CREATE UNIQUE INDEX "machinery_attributes_unique" ON "machinery_attributes" USING btree ("machinery_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "machinery_categories_slug_unique" ON "machinery_categories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "machinery_documents_machine_idx" ON "machinery_documents" USING btree ("machinery_id");--> statement-breakpoint
CREATE INDEX "machinery_images_machine_idx" ON "machinery_images" USING btree ("machinery_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "machinery_images_one_main" ON "machinery_images" USING btree ("machinery_id") WHERE is_main;--> statement-breakpoint
CREATE INDEX "messages_conversation_idx" ON "messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "messages_recipient_unread_idx" ON "messages" USING btree ("recipient_company_id") WHERE read_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_dedupe_unique" ON "notifications" USING btree ("user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "purchase_requests_machine_idx" ON "purchase_requests" USING btree ("machinery_id");--> statement-breakpoint
CREATE INDEX "purchase_requests_seller_idx" ON "purchase_requests" USING btree ("seller_company_id","status");--> statement-breakpoint
CREATE INDEX "purchase_requests_buyer_idx" ON "purchase_requests" USING btree ("buyer_company_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_requests_one_open" ON "purchase_requests" USING btree ("machinery_id","buyer_company_id") WHERE status in ('PENDING', 'INFO_REQUESTED');--> statement-breakpoint
CREATE INDEX "reports_status_idx" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_one_active" ON "reservations" USING btree ("machinery_id") WHERE status = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "saved_searches_user_idx" ON "saved_searches" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "stored_files_owner_idx" ON "stored_files" USING btree ("owner_company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "suspicious_activity_dedupe" ON "suspicious_activity" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "suspicious_activity_status_idx" ON "suspicious_activity" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "transactions_seller_idx" ON "transactions" USING btree ("seller_company_id");--> statement-breakpoint
CREATE INDEX "transactions_buyer_idx" ON "transactions" USING btree ("buyer_company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_one_open_per_machine" ON "transactions" USING btree ("machinery_id") WHERE status = 'PENDING_AGREEMENT';--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "watched_auction_idx" ON "watched_auctions" USING btree ("auction_id");