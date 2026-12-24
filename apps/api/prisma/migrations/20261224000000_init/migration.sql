-- CreateEnum
CREATE TYPE "Role" AS ENUM ('MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER', 'ADMIN');

-- CreateEnum
CREATE TYPE "OrgType" AS ENUM ('MANUFACTURER', 'DISTRIBUTOR', 'WAREHOUSE', 'RETAILER');

-- CreateEnum
CREATE TYPE "OrgStatus" AS ENUM ('PENDING', 'APPROVED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('ACTIVE', 'IN_TRANSIT', 'SOLD', 'RECALLED');

-- CreateEnum
CREATE TYPE "TransferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CustodyEventType" AS ENUM (
  'BATCH_CREATED',
  'TRANSFER_INITIATED',
  'TRANSFER_ACCEPTED',
  'TRANSFER_REJECTED',
  'TRANSFER_EXPIRED',
  'TRANSFER_CANCELLED',
  'SHIPPED',
  'RECEIVED',
  'STORED',
  'LISTED_FOR_SALE',
  'SOLD',
  'RECALLED'
);

-- CreateEnum
CREATE TYPE "QrStatus" AS ENUM ('ACTIVE', 'ROTATED', 'REVOKED');

-- CreateEnum
CREATE TYPE "AnchorStatus" AS ENUM ('PENDING', 'ANCHORED', 'FAILED');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM (
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'REFRESH',
  'REGISTER',
  'PASSWORD_CHANGE',
  'PASSWORD_RESET',
  'ROLE_CHANGE',
  'SUSPEND',
  'ORG_APPROVE',
  'ORG_STATUS_CHANGE'
);

-- CreateTable
CREATE TABLE "organizations" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "type" "OrgType" NOT NULL,
  "status" "OrgStatus" NOT NULL DEFAULT 'PENDING',
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "address" TEXT,
  "country" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
  "id" UUID NOT NULL,
  "email" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "role" "Role" NOT NULL,
  "organization_id" UUID,
  "email_verified" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_login_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "token_hash" TEXT NOT NULL,
  "family_id" UUID NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "replaced_by" UUID,
  "user_agent" TEXT,
  "ip" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
  "id" UUID NOT NULL,
  "product_code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "brand" TEXT,
  "description" TEXT,
  "category" TEXT,
  "sku" TEXT,
  "image_key" TEXT,
  "manufacturer_id" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "deleted_at" TIMESTAMP(3),
  CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batches" (
  "id" UUID NOT NULL,
  "batch_number" TEXT NOT NULL,
  "product_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL,
  "manufacturing_date" TIMESTAMP(3) NOT NULL,
  "expiry_date" TIMESTAMP(3) NOT NULL,
  "status" "BatchStatus" NOT NULL DEFAULT 'ACTIVE',
  "current_holder_id" UUID NOT NULL,
  "recall_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transfers" (
  "id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "from_org_id" UUID NOT NULL,
  "to_org_id" UUID NOT NULL,
  "status" "TransferStatus" NOT NULL DEFAULT 'PENDING',
  "initiated_by_id" UUID NOT NULL,
  "accepted_by_id" UUID,
  "note" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMP(3),
  CONSTRAINT "transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custody_events" (
  "id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "type" "CustodyEventType" NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "actor_org_id" UUID NOT NULL,
  "from_status" "BatchStatus",
  "to_status" "BatchStatus",
  "location_text" TEXT,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "metadata" JSONB,
  "seq" INTEGER NOT NULL,
  "hash" TEXT NOT NULL,
  "prev_hash" TEXT NOT NULL,
  "merkle_root" TEXT,
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "custody_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qr_tokens" (
  "id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "token" TEXT NOT NULL,
  "signature" TEXT NOT NULL,
  "status" "QrStatus" NOT NULL DEFAULT 'ACTIVE',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "scan_count" INTEGER NOT NULL DEFAULT 0,
  "last_scan_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "qr_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "payload_hash" TEXT NOT NULL,
  "leaf_index" INTEGER NOT NULL,
  "anchor_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anchors" (
  "id" UUID NOT NULL,
  "merkle_root" TEXT NOT NULL,
  "event_count" INTEGER NOT NULL,
  "status" "AnchorStatus" NOT NULL DEFAULT 'PENDING',
  "tx_hash" TEXT,
  "block_number" INTEGER,
  "chain_id" INTEGER NOT NULL,
  "contract_addr" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "anchored_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "anchors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL,
  "user_id" UUID,
  "action" "AuditAction" NOT NULL,
  "ip" TEXT,
  "user_agent" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
  "id" UUID NOT NULL,
  "key" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "status_code" INTEGER NOT NULL,
  "response_body" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_email_key" ON "organizations"("email");
CREATE INDEX "organizations_type_status_idx" ON "organizations"("type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_organization_id_role_idx" ON "users"("organization_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX "refresh_tokens_user_id_family_id_idx" ON "refresh_tokens"("user_id", "family_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");
CREATE INDEX "password_reset_tokens_user_id_expires_at_idx" ON "password_reset_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "products_manufacturer_id_deleted_at_idx" ON "products"("manufacturer_id", "deleted_at");
CREATE UNIQUE INDEX "products_manufacturer_id_product_code_key" ON "products"("manufacturer_id", "product_code");
CREATE UNIQUE INDEX "products_manufacturer_id_sku_key" ON "products"("manufacturer_id", "sku");

-- CreateIndex
CREATE INDEX "batches_current_holder_id_status_idx" ON "batches"("current_holder_id", "status");
CREATE INDEX "batches_expiry_date_idx" ON "batches"("expiry_date");
CREATE UNIQUE INDEX "batches_product_id_batch_number_key" ON "batches"("product_id", "batch_number");

-- CreateIndex
CREATE INDEX "transfers_to_org_id_status_idx" ON "transfers"("to_org_id", "status");
CREATE INDEX "transfers_batch_id_status_idx" ON "transfers"("batch_id", "status");

-- CreateIndex
CREATE INDEX "custody_events_batch_id_occurred_at_idx" ON "custody_events"("batch_id", "occurred_at");
CREATE UNIQUE INDEX "custody_events_batch_id_seq_key" ON "custody_events"("batch_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "qr_tokens_token_key" ON "qr_tokens"("token");
CREATE INDEX "qr_tokens_batch_id_status_idx" ON "qr_tokens"("batch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_event_id_key" ON "ledger_entries"("event_id");
CREATE INDEX "ledger_entries_batch_id_idx" ON "ledger_entries"("batch_id");
CREATE INDEX "ledger_entries_anchor_id_idx" ON "ledger_entries"("anchor_id");

-- CreateIndex
CREATE INDEX "anchors_status_created_at_idx" ON "anchors"("status", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "idempotency_records_expires_at_idx" ON "idempotency_records"("expires_at");
CREATE UNIQUE INDEX "idempotency_records_scope_key_key" ON "idempotency_records"("scope", "key");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_manufacturer_id_fkey" FOREIGN KEY ("manufacturer_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_current_holder_id_fkey" FOREIGN KEY ("current_holder_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custody_events" ADD CONSTRAINT "custody_events_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custody_events" ADD CONSTRAINT "custody_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_tokens" ADD CONSTRAINT "qr_tokens_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "custody_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_anchor_id_fkey" FOREIGN KEY ("anchor_id") REFERENCES "anchors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
