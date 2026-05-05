-- CreateEnum
CREATE TYPE "CustomerFollowStatus" AS ENUM ('newCustomer', 'sampleSending', 'negotiating', 'wonCustomer', 'repeatCustomer', 'lostCustomer');

-- CreateEnum
CREATE TYPE "ProductStatus" AS ENUM ('active', 'discontinued');

-- CreateEnum
CREATE TYPE "SalesOrderStatus" AS ENUM ('draft', 'confirmed', 'shipping', 'completed');

-- CreateEnum
CREATE TYPE "PurchaseOrderState" AS ENUM ('draft', 'final');

-- CreateEnum
CREATE TYPE "FinanceEntryType" AS ENUM ('income', 'expense');

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "phone" TEXT,
    "fax" TEXT,
    "mobile" TEXT,
    "address" TEXT,
    "postalCode" TEXT,
    "contactPerson" TEXT,
    "title" TEXT,
    "communicationMethod" TEXT,
    "notes" TEXT,
    "followStatus" "CustomerFollowStatus" NOT NULL DEFAULT 'newCustomer',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "companyNo" TEXT NOT NULL,
    "oemNo" TEXT,
    "vehicleModel" TEXT,
    "productName" TEXT NOT NULL,
    "productImage" TEXT,
    "supplier" TEXT,
    "supplierPrice" DOUBLE PRECISION,
    "salesPrice" DOUBLE PRECISION,
    "productSpec" TEXT,
    "productCategory" TEXT,
    "productClassification" TEXT,
    "grossWeight" DOUBLE PRECISION,
    "netWeight" DOUBLE PRECISION,
    "boxSpec" TEXT,
    "stockQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stockThreshold" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "ProductStatus" NOT NULL DEFAULT 'active',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Product_pkey" PRIMARY KEY ("companyNo")
);

-- CreateTable
CREATE TABLE "SalesOrder" (
    "orderNo" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "purchaseNo" TEXT,
    "oemNo" TEXT,
    "salesQty" DOUBLE PRECISION,
    "deliveryDate" TIMESTAMP(3),
    "amountRmb" DOUBLE PRECISION DEFAULT 0,
    "paymentTerm" TEXT,
    "status" "SalesOrderStatus" NOT NULL DEFAULT 'draft',
    "remarks" TEXT,
    "shipToCompany" TEXT,
    "shipToContact" TEXT,
    "shipToAddress" TEXT,
    "shipToCityZip" TEXT,
    "shipToCountry" TEXT,
    "shipToTelephone" TEXT,
    "shipToEmail" TEXT,
    "issuedByCompany" TEXT,
    "issuedByContact" TEXT,
    "issuedByAddress" TEXT,
    "issuedByCityZip" TEXT,
    "issuedByCountry" TEXT,
    "issuedByTelephone" TEXT,
    "issuedByEmail" TEXT,
    "bankBeneficiary" TEXT,
    "bankName" TEXT,
    "bankAccount" TEXT,
    "bankLinkedPo" TEXT,
    "bankCustomerId" TEXT,
    "itemNo" INTEGER,
    "facNo" TEXT,
    "itemName" TEXT,
    "itemPic" TEXT,
    "oeNo" TEXT,
    "itemQty" DOUBLE PRECISION,
    "exFactoryPrice" DOUBLE PRECISION,
    "totalAmountRmb" DOUBLE PRECISION,
    "priceTerm" TEXT,
    "bankCharge" TEXT,
    "leadTime" TEXT,
    "shipVia" TEXT,
    "destination" TEXT,
    "buyer" TEXT,
    "seller" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SalesOrder_pkey" PRIMARY KEY ("orderNo")
);

-- CreateTable
CREATE TABLE "SalesOrderItem" (
    "id" TEXT NOT NULL,
    "salesOrderNo" TEXT NOT NULL,
    "productNo" TEXT,
    "itemNo" INTEGER,
    "facNo" TEXT,
    "itemName" TEXT,
    "itemPic" TEXT,
    "oeNo" TEXT,
    "qty" DOUBLE PRECISION,
    "exFactoryPrice" DOUBLE PRECISION,
    "totalAmountRmb" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "poNo" TEXT NOT NULL,
    "linkedSalesNo" TEXT,
    "oemNo" TEXT,
    "supplier" TEXT,
    "deliveryDate" TIMESTAMP(3),
    "qty" DOUBLE PRECISION,
    "purchaseQty" DOUBLE PRECISION,
    "unitPrice" DOUBLE PRECISION,
    "totalAmount" DOUBLE PRECISION,
    "freight" DOUBLE PRECISION,
    "packaging" TEXT,
    "shippingMark" TEXT,
    "remarks" TEXT,
    "state" "PurchaseOrderState" NOT NULL DEFAULT 'draft',
    "contractNo" TEXT,
    "contractDate" TIMESTAMP(3),
    "buyerName" TEXT,
    "customerNo" TEXT,
    "productName" TEXT,
    "productPic" TEXT,
    "oeNo" TEXT,
    "partyBuyerCompany" TEXT,
    "partySellerCompany" TEXT,
    "partyBuyerAddress" TEXT,
    "partySellerAddress" TEXT,
    "partyBuyerPhone" TEXT,
    "partySellerPhone" TEXT,
    "partyBuyerAgent" TEXT,
    "partySellerAgent" TEXT,
    "partyBuyerStamp" TEXT,
    "partySellerStamp" TEXT,
    "markOemNo" TEXT,
    "markQty" TEXT,
    "markNetWeight" TEXT,
    "markGrossWeight" TEXT,
    "markMeas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("poNo")
);

-- CreateTable
CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "purchaseOrderNo" TEXT NOT NULL,
    "productNo" TEXT,
    "itemNo" INTEGER,
    "customerNo" TEXT,
    "productName" TEXT,
    "productPic" TEXT,
    "oeNo" TEXT,
    "qty" DOUBLE PRECISION,
    "unitPrice" DOUBLE PRECISION,
    "totalAmount" DOUBLE PRECISION,
    "packaging" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shipment" (
    "shipmentNo" TEXT NOT NULL,
    "salesNo" TEXT,
    "purchaseNo" TEXT,
    "shipmentDate" TIMESTAMP(3),
    "deliveryDate" TIMESTAMP(3),
    "logisticsCompany" TEXT,
    "trackingNo" TEXT,
    "qty" DOUBLE PRECISION,
    "ctns" DOUBLE PRECISION,
    "gwTotal" DOUBLE PRECISION,
    "cbm" DOUBLE PRECISION,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Shipment_pkey" PRIMARY KEY ("shipmentNo")
);

-- CreateTable
CREATE TABLE "ShipmentItem" (
    "id" TEXT NOT NULL,
    "shipmentNo" TEXT NOT NULL,
    "productNo" TEXT,
    "itemNo" INTEGER,
    "oem" TEXT,
    "des" TEXT,
    "qty" DOUBLE PRECISION,
    "pcsPerCtn" DOUBLE PRECISION,
    "ctns" DOUBLE PRECISION,
    "length" DOUBLE PRECISION,
    "width" DOUBLE PRECISION,
    "height" DOUBLE PRECISION,
    "nwPerCtn" DOUBLE PRECISION,
    "gwPerCtn" DOUBLE PRECISION,
    "nwTotal" DOUBLE PRECISION,
    "gwTotal" DOUBLE PRECISION,
    "cbm" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShipmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceEntry" (
    "id" TEXT NOT NULL,
    "type" "FinanceEntryType" NOT NULL,
    "category" TEXT,
    "linkedSalesNo" TEXT,
    "linkedPurchaseNo" TEXT,
    "amount" DOUBLE PRECISION,
    "currency" TEXT,
    "exchangeRate" DOUBLE PRECISION,
    "collectionFee" DOUBLE PRECISION,
    "netAmount" DOUBLE PRECISION,
    "date" TIMESTAMP(3),
    "method" TEXT,
    "counterparty" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "FinanceEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "url" TEXT,
    "size" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Customer_contactPerson_idx" ON "Customer"("contactPerson");

-- CreateIndex
CREATE INDEX "Customer_phone_idx" ON "Customer"("phone");

-- CreateIndex
CREATE INDEX "Customer_followStatus_idx" ON "Customer"("followStatus");

-- CreateIndex
CREATE INDEX "Product_oemNo_idx" ON "Product"("oemNo");

-- CreateIndex
CREATE INDEX "Product_supplier_idx" ON "Product"("supplier");

-- CreateIndex
CREATE INDEX "Product_status_idx" ON "Product"("status");

-- CreateIndex
CREATE INDEX "SalesOrder_customerId_idx" ON "SalesOrder"("customerId");

-- CreateIndex
CREATE INDEX "SalesOrder_purchaseNo_idx" ON "SalesOrder"("purchaseNo");

-- CreateIndex
CREATE INDEX "SalesOrder_oemNo_idx" ON "SalesOrder"("oemNo");

-- CreateIndex
CREATE INDEX "SalesOrder_deliveryDate_idx" ON "SalesOrder"("deliveryDate");

-- CreateIndex
CREATE INDEX "SalesOrder_status_idx" ON "SalesOrder"("status");

-- CreateIndex
CREATE INDEX "SalesOrderItem_salesOrderNo_idx" ON "SalesOrderItem"("salesOrderNo");

-- CreateIndex
CREATE INDEX "SalesOrderItem_productNo_idx" ON "SalesOrderItem"("productNo");

-- CreateIndex
CREATE INDEX "PurchaseOrder_linkedSalesNo_idx" ON "PurchaseOrder"("linkedSalesNo");

-- CreateIndex
CREATE INDEX "PurchaseOrder_oemNo_idx" ON "PurchaseOrder"("oemNo");

-- CreateIndex
CREATE INDEX "PurchaseOrder_supplier_idx" ON "PurchaseOrder"("supplier");

-- CreateIndex
CREATE INDEX "PurchaseOrder_deliveryDate_idx" ON "PurchaseOrder"("deliveryDate");

-- CreateIndex
CREATE INDEX "PurchaseOrder_state_idx" ON "PurchaseOrder"("state");

-- CreateIndex
CREATE INDEX "PurchaseOrderItem_purchaseOrderNo_idx" ON "PurchaseOrderItem"("purchaseOrderNo");

-- CreateIndex
CREATE INDEX "PurchaseOrderItem_productNo_idx" ON "PurchaseOrderItem"("productNo");

-- CreateIndex
CREATE INDEX "Shipment_salesNo_idx" ON "Shipment"("salesNo");

-- CreateIndex
CREATE INDEX "Shipment_purchaseNo_idx" ON "Shipment"("purchaseNo");

-- CreateIndex
CREATE INDEX "Shipment_deliveryDate_idx" ON "Shipment"("deliveryDate");

-- CreateIndex
CREATE INDEX "ShipmentItem_shipmentNo_idx" ON "ShipmentItem"("shipmentNo");

-- CreateIndex
CREATE INDEX "ShipmentItem_productNo_idx" ON "ShipmentItem"("productNo");

-- CreateIndex
CREATE INDEX "FinanceEntry_type_idx" ON "FinanceEntry"("type");

-- CreateIndex
CREATE INDEX "FinanceEntry_linkedSalesNo_idx" ON "FinanceEntry"("linkedSalesNo");

-- CreateIndex
CREATE INDEX "FinanceEntry_linkedPurchaseNo_idx" ON "FinanceEntry"("linkedPurchaseNo");

-- CreateIndex
CREATE INDEX "FinanceEntry_date_idx" ON "FinanceEntry"("date");

-- CreateIndex
CREATE INDEX "Attachment_entityType_entityId_idx" ON "Attachment"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesOrderItem" ADD CONSTRAINT "SalesOrderItem_salesOrderNo_fkey" FOREIGN KEY ("salesOrderNo") REFERENCES "SalesOrder"("orderNo") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesOrderItem" ADD CONSTRAINT "SalesOrderItem_productNo_fkey" FOREIGN KEY ("productNo") REFERENCES "Product"("companyNo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_linkedSalesNo_fkey" FOREIGN KEY ("linkedSalesNo") REFERENCES "SalesOrder"("orderNo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_purchaseOrderNo_fkey" FOREIGN KEY ("purchaseOrderNo") REFERENCES "PurchaseOrder"("poNo") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_productNo_fkey" FOREIGN KEY ("productNo") REFERENCES "Product"("companyNo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_salesNo_fkey" FOREIGN KEY ("salesNo") REFERENCES "SalesOrder"("orderNo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_purchaseNo_fkey" FOREIGN KEY ("purchaseNo") REFERENCES "PurchaseOrder"("poNo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentItem" ADD CONSTRAINT "ShipmentItem_shipmentNo_fkey" FOREIGN KEY ("shipmentNo") REFERENCES "Shipment"("shipmentNo") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentItem" ADD CONSTRAINT "ShipmentItem_productNo_fkey" FOREIGN KEY ("productNo") REFERENCES "Product"("companyNo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceEntry" ADD CONSTRAINT "FinanceEntry_linkedSalesNo_fkey" FOREIGN KEY ("linkedSalesNo") REFERENCES "SalesOrder"("orderNo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceEntry" ADD CONSTRAINT "FinanceEntry_linkedPurchaseNo_fkey" FOREIGN KEY ("linkedPurchaseNo") REFERENCES "PurchaseOrder"("poNo") ON DELETE SET NULL ON UPDATE CASCADE;
