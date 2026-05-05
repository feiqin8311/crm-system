CREATE TABLE "dim_crm_supplier" (
    "supplierNo" TEXT NOT NULL,
    "supplierName" TEXT NOT NULL,
    "contactPerson" TEXT,
    "title" TEXT,
    "mobile" TEXT,
    "phone" TEXT,
    "fax" TEXT,
    "address" TEXT,
    "website" TEXT,
    "email" TEXT,
    "qq" TEXT,
    "wechat" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "dim_crm_supplier_pkey" PRIMARY KEY ("supplierNo")
);

CREATE INDEX "dim_crm_supplier_supplierName_idx" ON "dim_crm_supplier"("supplierName");
CREATE INDEX "dim_crm_supplier_contactPerson_idx" ON "dim_crm_supplier"("contactPerson");
CREATE INDEX "dim_crm_supplier_phone_idx" ON "dim_crm_supplier"("phone");
