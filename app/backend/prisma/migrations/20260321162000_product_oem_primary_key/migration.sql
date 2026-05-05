-- Switch Product primary key from companyNo to oemNo.
-- The product table is intentionally cleared so the SCANIA import can be rerun
-- with one OEM value per row.

ALTER TABLE "fact_crm_sales_order_detail" DROP CONSTRAINT IF EXISTS "SalesOrderItem_productNo_fkey";
ALTER TABLE "fact_crm_purchase_order_detail" DROP CONSTRAINT IF EXISTS "PurchaseOrderItem_productNo_fkey";
ALTER TABLE "fact_crm_shipment_detail" DROP CONSTRAINT IF EXISTS "ShipmentItem_productNo_fkey";

TRUNCATE TABLE "dim_crm_product" RESTART IDENTITY CASCADE;

ALTER TABLE "dim_crm_product" DROP CONSTRAINT IF EXISTS "Product_pkey";
ALTER TABLE "dim_crm_product" ALTER COLUMN "oemNo" SET NOT NULL;
ALTER TABLE "dim_crm_product" ADD CONSTRAINT "Product_pkey" PRIMARY KEY ("oemNo");

CREATE INDEX IF NOT EXISTS "Product_companyNo_idx" ON "dim_crm_product" ("companyNo");

ALTER TABLE "fact_crm_sales_order_detail"
  ADD CONSTRAINT "SalesOrderItem_productNo_fkey"
  FOREIGN KEY ("productNo") REFERENCES "dim_crm_product"("oemNo")
  ON UPDATE CASCADE ON DELETE SET NULL;

ALTER TABLE "fact_crm_purchase_order_detail"
  ADD CONSTRAINT "PurchaseOrderItem_productNo_fkey"
  FOREIGN KEY ("productNo") REFERENCES "dim_crm_product"("oemNo")
  ON UPDATE CASCADE ON DELETE SET NULL;

ALTER TABLE "fact_crm_shipment_detail"
  ADD CONSTRAINT "ShipmentItem_productNo_fkey"
  FOREIGN KEY ("productNo") REFERENCES "dim_crm_product"("oemNo")
  ON UPDATE CASCADE ON DELETE SET NULL;
