import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboardSummary } from './dashboard-summary';

test('buildDashboardSummary aggregates KPI, trend, flow, and low stock data', () => {
  const summary = buildDashboardSummary({
    now: '2026-04-04',
    totals: {
      customers: 2,
      products: 3,
      salesOrders: 2,
      purchaseOrders: 2,
      shipments: 2,
      financeEntries: 4
    },
    products: [
      { companyNo: 'A001', productName: 'Brake Pad', stockQty: 2, stockThreshold: 5 },
      { companyNo: 'A002', productName: 'Oil Filter', stockQty: 6, stockThreshold: 5 },
      { companyNo: 'A003', productName: 'Wheel Hub', stockQty: 1, stockThreshold: 3 }
    ],
    salesOrders: [
      { orderNo: 'SO-1', deliveryDate: '2026-04-05' },
      { orderNo: 'SO-2', deliveryDate: '2026-04-10' }
    ],
    purchaseOrders: [
      { poNo: 'PO-1', linkedSalesNo: 'SO-1', deliveryDate: '2026-04-04' },
      { poNo: 'PO-2', linkedSalesNo: '', deliveryDate: '2026-04-11' }
    ],
    shipments: [
      { shipmentNo: 'SH-1', deliveryDate: '2026-04-06' },
      { shipmentNo: 'SH-2', deliveryDate: '2026-04-13' }
    ],
    financeEntries: [
      { date: '2026-03-31', type: 'income', amount: 300 },
      { date: '2026-04-02', type: 'expense', amount: 120 },
      { date: '2026-04-04', type: 'income', amount: 200 },
      { date: '2026-04-04', type: 'expense', amount: 50 }
    ]
  });

  assert.deepEqual(summary.kpis, [
    { label: '客户覆盖', value: 2, hint: '当前录入客户档案', tone: 'light-blue' },
    { label: '订单联动', value: 4, hint: '销售 + 采购全链路', tone: 'light-teal' },
    { label: '库存预警', value: 2, hint: '需优先补货 SKU', tone: 'light-purple' },
    { label: '资金净额', value: 330, hint: '后端收支汇总', tone: 'light-grey' }
  ]);

  assert.deepEqual(summary.financeTrend.labels, [
    '2026-03-29',
    '2026-03-30',
    '2026-03-31',
    '2026-04-01',
    '2026-04-02',
    '2026-04-03',
    '2026-04-04'
  ]);
  assert.deepEqual(summary.financeTrend.income, [0, 0, 300, 0, 0, 0, 200]);
  assert.deepEqual(summary.financeTrend.expense, [0, 0, 0, 0, 120, 0, 50]);

  assert.deepEqual(summary.deliveryTrend.labels, [
    '2026-04-04',
    '2026-04-05',
    '2026-04-06',
    '2026-04-07',
    '2026-04-08',
    '2026-04-09',
    '2026-04-10'
  ]);
  assert.deepEqual(summary.deliveryTrend.sales, [0, 1, 0, 0, 0, 0, 1]);
  assert.deepEqual(summary.deliveryTrend.purchase, [1, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(summary.deliveryTrend.shipment, [0, 0, 1, 0, 0, 0, 0]);

  assert.deepEqual(summary.flowRows, [
    { id: 'PO-1', type: '采购', deliveryDate: '2026-04-04', status: 'upcoming' },
    { id: 'SO-1', type: '销售', deliveryDate: '2026-04-05', status: 'upcoming' },
    { id: 'SH-1', type: '发货', deliveryDate: '2026-04-06', status: 'upcoming' },
    { id: 'SO-2', type: '销售', deliveryDate: '2026-04-10', status: 'normal' }
  ]);

  assert.deepEqual(summary.lowStockRows, [
    { companyNo: 'A001', productName: 'Brake Pad', stockQty: 2, stockThreshold: 5, status: 'warning' },
    { companyNo: 'A003', productName: 'Wheel Hub', stockQty: 1, stockThreshold: 3, status: 'warning' }
  ]);

  assert.deepEqual(summary.healthMetrics, [
    { label: '库存健康度', value: '33%', percent: 33, note: '2 个 SKU 低于预警', tone: 'tone-emerald' },
    { label: '采购联动率', value: '50%', percent: 50, note: '1/2 销售单已挂采购', tone: 'tone-blue' },
    { label: '发货覆盖率', value: '100%', percent: 100, note: '2/2 采购单进入发货', tone: 'tone-violet' },
    { label: '净现金留存', value: 330, percent: 66, note: '回款 500 / 支出 170', tone: 'tone-amber' }
  ]);
});
