ALTER TABLE "dim_crm_product" ADD COLUMN "supplierNo" TEXT;
ALTER TABLE "dim_crm_product" ADD COLUMN "remarks" TEXT;

CREATE INDEX "dim_crm_product_supplierNo_idx" ON "dim_crm_product"("supplierNo");
