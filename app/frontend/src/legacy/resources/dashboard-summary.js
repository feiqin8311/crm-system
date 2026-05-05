function normalizeList(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeTotals(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    customers: Number(source.customers || 0),
    products: Number(source.products || 0),
    salesOrders: Number(source.salesOrders || 0),
    purchaseOrders: Number(source.purchaseOrders || 0),
    shipments: Number(source.shipments || 0),
    financeEntries: Number(source.financeEntries || 0)
  };
}

function normalizeTrend(value, keys) {
  const source = value && typeof value === 'object' ? value : {};
  return keys.reduce((result, key) => {
    result[key] = normalizeList(source[key]);
    return result;
  }, {});
}

export function buildDashboardViewModel(summary) {
  const source = summary && typeof summary === 'object' ? summary : {};

  return {
    totals: normalizeTotals(source.totals),
    kpis: normalizeList(source.kpis),
    financeTrend: normalizeTrend(source.financeTrend, ['labels', 'income', 'expense']),
    deliveryTrend: normalizeTrend(source.deliveryTrend, ['labels', 'sales', 'purchase', 'shipment']),
    flowRows: normalizeList(source.flowRows),
    lowStockRows: normalizeList(source.lowStockRows),
    healthMetrics: normalizeList(source.healthMetrics)
  };
}
