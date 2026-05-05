ALTER TABLE "fact_crm_sales_order_detail" DROP CONSTRAINT IF EXISTS "SalesOrderItem_productNo_fkey";
ALTER TABLE "fact_crm_purchase_order_detail" DROP CONSTRAINT IF EXISTS "PurchaseOrderItem_productNo_fkey";
ALTER TABLE "fact_crm_shipment_detail" DROP CONSTRAINT IF EXISTS "ShipmentItem_productNo_fkey";

ALTER TABLE "dim_crm_product" DROP CONSTRAINT IF EXISTS "Product_pkey";
ALTER TABLE "dim_crm_product" ADD COLUMN IF NOT EXISTS "id" TEXT;
UPDATE "dim_crm_product"
SET "id" = md5(COALESCE("companyNo", '') || '::' || COALESCE("oemNo", '') || '::' || clock_timestamp()::text)
WHERE "id" IS NULL;
ALTER TABLE "dim_crm_product" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "dim_crm_product" ALTER COLUMN "id" SET DEFAULT md5((random())::text || (clock_timestamp())::text);
ALTER TABLE "dim_crm_product" ADD CONSTRAINT "Product_pkey" PRIMARY KEY ("id");

DROP INDEX IF EXISTS "Product_oemNo_key";
DROP INDEX IF EXISTS "dim_crm_product_companyNo_oemNo_key";
CREATE UNIQUE INDEX IF NOT EXISTS "dim_crm_product_companyNo_oemNo_key" ON "dim_crm_product"("companyNo", "oemNo");
CREATE INDEX IF NOT EXISTS "Product_oemNo_idx" ON "dim_crm_product"("oemNo");
