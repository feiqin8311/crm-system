import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboardViewModel } from './dashboard-summary.js';

test('buildDashboardViewModel normalizes summary payload for dashboard rendering', () => {
  const result = buildDashboardViewModel({
    totals: { customers: '3', products: 2 },
    kpis: [{ label: 'A' }],
    financeTrend: { labels: ['2026-04-01'], income: [10] },
    deliveryTrend: { labels: ['2026-04-02'], sales: [1] },
    flowRows: [{ id: 'SO-1' }],
    lowStockRows: [{ companyNo: 'A1' }],
    healthMetrics: [{ label: '库存健康度' }]
  });

  assert.deepEqual(result, {
    totals: {
      customers: 3,
      products: 2,
      salesOrders: 0,
      purchaseOrders: 0,
      shipments: 0,
      financeEntries: 0
    },
    kpis: [{ label: 'A' }],
    financeTrend: { labels: ['2026-04-01'], income: [10], expense: [] },
    deliveryTrend: { labels: ['2026-04-02'], sales: [1], purchase: [], shipment: [] },
    flowRows: [{ id: 'SO-1' }],
    lowStockRows: [{ companyNo: 'A1' }],
    healthMetrics: [{ label: '库存健康度' }]
  });
});
