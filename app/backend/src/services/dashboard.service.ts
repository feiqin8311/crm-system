import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { buildDashboardSummary } from './dashboard-summary';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary() {
    const [customers, productsCount, salesOrdersCount, purchaseOrdersCount, shipmentsCount, financeEntriesCount, products, salesOrders, purchaseOrders, shipments, financeEntries] = await Promise.all([
      this.prisma.customer.count({ where: { deletedAt: null } }),
      this.prisma.product.count({ where: { deletedAt: null } }),
      this.prisma.salesOrder.count({ where: { deletedAt: null } }),
      this.prisma.purchaseOrder.count({ where: { deletedAt: null } }),
      this.prisma.shipment.count({ where: { deletedAt: null } }),
      this.prisma.financeEntry.count({ where: { deletedAt: null } }),
      this.prisma.product.findMany({
        where: { deletedAt: null },
        select: { companyNo: true, productName: true, stockQty: true, stockThreshold: true }
      }),
      this.prisma.salesOrder.findMany({
        where: { deletedAt: null },
        select: { orderNo: true, deliveryDate: true }
      }),
      this.prisma.purchaseOrder.findMany({
        where: { deletedAt: null },
        select: { poNo: true, linkedSalesNo: true, deliveryDate: true }
      }),
      this.prisma.shipment.findMany({
        where: { deletedAt: null },
        select: { shipmentNo: true, deliveryDate: true }
      }),
      this.prisma.financeEntry.findMany({
        where: { deletedAt: null },
        select: { date: true, type: true, amount: true }
      })
    ]);

    return buildDashboardSummary({
      totals: {
        customers,
        products: productsCount,
        salesOrders: salesOrdersCount,
        purchaseOrders: purchaseOrdersCount,
        shipments: shipmentsCount,
        financeEntries: financeEntriesCount
      },
      products,
      salesOrders,
      purchaseOrders,
      shipments,
      financeEntries
    });
  }
}
