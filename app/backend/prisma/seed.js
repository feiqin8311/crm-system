"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
async function main() {
    await prisma.financeEntry.deleteMany();
    await prisma.shipmentItem.deleteMany();
    await prisma.shipment.deleteMany();
    await prisma.purchaseOrderItem.deleteMany();
    await prisma.purchaseOrder.deleteMany();
    await prisma.salesOrderItem.deleteMany();
    await prisma.salesOrder.deleteMany();
    await prisma.product.deleteMany();
    await prisma.customer.deleteMany();
    await prisma.customer.createMany({
        data: [
            { id: 'C001', phone: '0755-86550001', fax: '0755-86550009', mobile: '13800000001', address: '深圳市南山区科技园南区 18 号', postalCode: '518057', contactPerson: '周敏', title: '采购经理', communicationMethod: '微信', followStatus: client_1.CustomerFollowStatus.wonCustomer, createdAt: new Date('2026-02-20'), updatedAt: new Date('2026-03-03') },
            { id: 'C002', phone: '0574-87880002', fax: '0574-87880008', mobile: '13900000002', address: '宁波市鄞州区贸城中路 88 号', postalCode: '315100', contactPerson: '林凯', title: '业务主管', communicationMethod: '电话', followStatus: client_1.CustomerFollowStatus.negotiating, createdAt: new Date('2026-02-26'), updatedAt: new Date('2026-03-05') }
        ]
    });
    await prisma.product.createMany({
        data: [
            { companyNo: 'GS-1001', oemNo: 'OEM-7788', vehicleModel: 'Toyota Corolla 2019-2023', productName: '前制动盘', productImage: 'https://picsum.photos/seed/brake-disc/64', supplier: '宁波冠盛汽配', supplierPrice: 135, salesPrice: 168, productSpec: '通风盘 276mm', productCategory: '制动系统', productClassification: '底盘件', grossWeight: 8.6, netWeight: 7.9, boxSpec: '2件/箱 32x32x12cm', stockQty: 30, stockThreshold: 20, status: client_1.ProductStatus.active, updatedAt: new Date('2026-03-08') },
            { companyNo: 'GS-1002', oemNo: 'OEM-9022', vehicleModel: 'Honda CR-V 2018-2022', productName: '机油滤清器', productImage: 'https://picsum.photos/seed/oil-filter/64', supplier: '台州华驰配件', supplierPrice: 18, salesPrice: 28, productSpec: '螺纹 M20 x 1.5', productCategory: '滤清系统', productClassification: '保养件', grossWeight: 0.42, netWeight: 0.35, boxSpec: '50件/箱 54x28x24cm', stockQty: 8, stockThreshold: 10, status: client_1.ProductStatus.active, updatedAt: new Date('2026-03-08') },
            { companyNo: 'GS-1003', oemNo: 'OEM-4410', vehicleModel: 'Ford Ranger 2020-2024', productName: '后减震器', productImage: 'https://picsum.photos/seed/shock-absorber/64', supplier: '广州远航悬挂', supplierPrice: 92, salesPrice: 128, productSpec: '充气式 485mm', productCategory: '悬挂系统', productClassification: '底盘件', grossWeight: 3.4, netWeight: 3.0, boxSpec: '8件/箱 68x30x20cm', stockQty: 16, stockThreshold: 12, status: client_1.ProductStatus.discontinued, updatedAt: new Date('2026-03-06') }
        ]
    });
    await prisma.salesOrder.create({
        data: {
            orderNo: 'SO-001',
            customerId: 'C001',
            purchaseNo: 'PO-001',
            oemNo: 'OEM-7788',
            salesQty: 100,
            oeNo: 'OEM-7788',
            exFactoryPrice: 680,
            itemQty: 100,
            deliveryDate: new Date('2026-03-11'),
            amountRmb: 68000,
            paymentTerm: 'T/T 30/70',
            status: client_1.SalesOrderStatus.confirmed,
            remarks: '',
            items: {
                create: [{
                        itemNo: 1,
                        facNo: 'GS-1001',
                        itemName: '前制动盘',
                        itemPic: 'https://picsum.photos/seed/brake-disc/64',
                        oeNo: 'OEM-7788',
                        qty: 100,
                        exFactoryPrice: 680,
                        totalAmountRmb: 68000
                    }]
            }
        }
    });
    await prisma.salesOrder.create({
        data: {
            orderNo: 'SO-002',
            customerId: 'C002',
            purchaseNo: '',
            oemNo: 'OEM-9022',
            salesQty: 60,
            oeNo: 'OEM-9022',
            exFactoryPrice: 416,
            itemQty: 60,
            deliveryDate: new Date('2026-03-06'),
            amountRmb: 25000,
            paymentTerm: 'T/T 100%',
            status: client_1.SalesOrderStatus.shipping,
            remarks: 'Urgent'
        }
    });
    await prisma.purchaseOrder.create({
        data: {
            poNo: 'PO-001',
            linkedSalesNo: 'SO-001',
            oemNo: 'OEM-7788',
            supplier: 'Ningbo Supply Co',
            deliveryDate: new Date('2026-03-10'),
            qty: 300,
            purchaseQty: 300,
            unitPrice: 120,
            totalAmount: 36000,
            freight: 5000,
            packaging: 'Carton',
            shippingMark: 'ATLAS',
            remarks: '',
            state: client_1.PurchaseOrderState.final,
            items: {
                create: [{
                        itemNo: 1,
                        customerNo: 'C001',
                        productName: '前制动盘',
                        productPic: 'https://picsum.photos/seed/brake-disc/64',
                        oeNo: 'OEM-7788',
                        qty: 300,
                        unitPrice: 120,
                        totalAmount: 36000,
                        packaging: 'Carton'
                    }]
            }
        }
    });
    await prisma.shipment.create({
        data: {
            shipmentNo: 'SH-001',
            salesNo: 'SO-001',
            purchaseNo: 'PO-001',
            shipmentDate: new Date('2026-03-07'),
            deliveryDate: new Date('2026-03-12'),
            logisticsCompany: 'DHL',
            trackingNo: 'DHL998812',
            qty: 300,
            ctns: 20,
            gwTotal: 460,
            cbm: 3.6,
            remarks: '',
            items: {
                create: [{
                        itemNo: 1,
                        oem: 'OEM-7788',
                        des: '前制动盘',
                        qty: 300,
                        pcsPerCtn: 15,
                        ctns: 20,
                        length: 68,
                        width: 30,
                        height: 20,
                        nwPerCtn: 22,
                        gwPerCtn: 23,
                        nwTotal: 440,
                        gwTotal: 460,
                        cbm: 3.6
                    }]
            }
        }
    });
    await prisma.financeEntry.createMany({
        data: [
            { id: 'F001', type: client_1.FinanceEntryType.income, linkedSalesNo: 'SO-001', amount: 20000, currency: 'RMB', date: new Date('2026-03-02'), method: '银行', notes: 'Deposit' },
            { id: 'F002', type: client_1.FinanceEntryType.expense, linkedSalesNo: 'SO-001', linkedPurchaseNo: 'PO-001', amount: 5000, currency: 'RMB', date: new Date('2026-03-04'), method: '银行', notes: 'Shipping fee' }
        ]
    });
}
main()
    .then(async () => {
    await prisma.$disconnect();
})
    .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
});
//# sourceMappingURL=seed.js.map