ALTER TABLE "dim_crm_customer"
ADD COLUMN IF NOT EXISTS "customerName" TEXT;

CREATE INDEX IF NOT EXISTS "dim_crm_customer_customerName_idx"
ON "dim_crm_customer"("customerName");
