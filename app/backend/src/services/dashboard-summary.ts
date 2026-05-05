export type DashboardTotals = {
  customers: number;
  products: number;
  salesOrders: number;
  purchaseOrders: number;
  shipments: number;
  financeEntries: number;
};

type ProductRow = {
  companyNo?: string | null;
  productName?: string | null;
  stockQty?: number | null;
  stockThreshold?: number | null;
};

type SalesOrderRow = {
  orderNo?: string | null;
  deliveryDate?: string | Date | null;
};

type PurchaseOrderRow = {
  poNo?: string | null;
  linkedSalesNo?: string | null;
  deliveryDate?: string | Date | null;
};

type ShipmentRow = {
  shipmentNo?: string | null;
  deliveryDate?: string | Date | null;
};

type FinanceEntryRow = {
  date?: string | Date | null;
  type?: string | null;
  amount?: number | null;
};

type BuildDashboardSummaryInput = {
  now?: string | Date;
  totals: DashboardTotals;
  products: ProductRow[];
  salesOrders: SalesOrderRow[];
  purchaseOrders: PurchaseOrderRow[];
  shipments: ShipmentRow[];
  financeEntries: FinanceEntryRow[];
};

function toDayString(value: string | Date | null | undefined) {
  if (!value) return '';
  if (value instanceof Date) {
    return [
      value.getUTCFullYear(),
      String(value.getUTCMonth() + 1).padStart(2, '0'),
      String(value.getUTCDate()).padStart(2, '0')
    ].join('-');
  }
  return String(value).slice(0, 10);
}

function parseDay(value: string | Date | null | undefined) {
  const day = toDayString(value);
  if (!day) return null;
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return null;
  return new Date(Date.UTC(year, month - 1, date));
}

function shiftDay(day: string, delta: number) {
  const date = parseDay(day);
  if (!date) return day;
  date.setUTCDate(date.getUTCDate() + delta);
  return toDayString(date);
}

function buildDateRange(endDay: string, days: number, direction: 'past' | 'future') {
  return Array.from({ length: days }, (_, index) => shiftDay(endDay, direction === 'future' ? index : index - (days - 1)));
}

function dayDiff(nowDay: string, target: string | Date | null | undefined) {
  const now = parseDay(nowDay);
  const current = parseDay(target);
  if (!now || !current) return Number.POSITIVE_INFINITY;
  return Math.ceil((current.getTime() - now.getTime()) / 86400000);
}

function warningLevel(nowDay: string, target: string | Date | null | undefined) {
  const diff = dayDiff(nowDay, target);
  if (diff < 0) return 'overdue';
  if (diff <= 3) return 'upcoming';
  return 'normal';
}

function isIncomeType(type?: string | null) {
  return String(type || '').toLowerCase() === 'income';
}

function isExpenseType(type?: string | null) {
  return String(type || '').toLowerCase() === 'expense';
}

export function buildDashboardSummary(input: BuildDashboardSummaryInput) {
  const nowDay = toDayString(input.now || new Date());
  const lowStockProducts = (input.products || [])
    .filter((product) => Number(product.stockQty || 0) < Number(product.stockThreshold || 0))
    .sort((a, b) => String(a.companyNo || '').localeCompare(String(b.companyNo || '')));

  const lowStockRows = lowStockProducts
    .slice(0, 6)
    .map((product) => ({
      companyNo: String(product.companyNo || ''),
      productName: String(product.productName || ''),
      stockQty: Number(product.stockQty || 0),
      stockThreshold: Number(product.stockThreshold || 0),
      status: 'warning'
    }));

  const financeLabels = buildDateRange(nowDay, 7, 'past');
  const financeIncome = new Map(financeLabels.map((label) => [label, 0]));
  const financeExpense = new Map(financeLabels.map((label) => [label, 0]));

  (input.financeEntries || []).forEach((entry) => {
    const day = toDayString(entry.date);
    if (financeIncome.has(day) && isIncomeType(entry.type)) {
      financeIncome.set(day, financeIncome.get(day)! + Number(entry.amount || 0));
    }
    if (financeExpense.has(day) && isExpenseType(entry.type)) {
      financeExpense.set(day, financeExpense.get(day)! + Number(entry.amount || 0));
    }
  });

  const deliveryLabels = buildDateRange(nowDay, 7, 'future');
  const createDeliveryMap = () => new Map(deliveryLabels.map((label) => [label, 0]));
  const salesMap = createDeliveryMap();
  const purchaseMap = createDeliveryMap();
  const shipmentMap = createDeliveryMap();

  (input.salesOrders || []).forEach((row) => {
    const day = toDayString(row.deliveryDate);
    if (salesMap.has(day)) salesMap.set(day, salesMap.get(day)! + 1);
  });
  (input.purchaseOrders || []).forEach((row) => {
    const day = toDayString(row.deliveryDate);
    if (purchaseMap.has(day)) purchaseMap.set(day, purchaseMap.get(day)! + 1);
  });
  (input.shipments || []).forEach((row) => {
    const day = toDayString(row.deliveryDate);
    if (shipmentMap.has(day)) shipmentMap.set(day, shipmentMap.get(day)! + 1);
  });

  const flowRows = [
    ...(input.salesOrders || []).map((row) => ({ id: String(row.orderNo || ''), type: '销售', deliveryDate: toDayString(row.deliveryDate) })),
    ...(input.purchaseOrders || []).map((row) => ({ id: String(row.poNo || ''), type: '采购', deliveryDate: toDayString(row.deliveryDate) })),
    ...(input.shipments || []).map((row) => ({ id: String(row.shipmentNo || ''), type: '发货', deliveryDate: toDayString(row.deliveryDate) }))
  ]
    .filter((row) => row.id && row.deliveryDate && dayDiff(nowDay, row.deliveryDate) < 7)
    .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate) || a.id.localeCompare(b.id))
    .slice(0, 6)
    .map((row) => ({
      ...row,
      status: warningLevel(nowDay, row.deliveryDate)
    }));

  const income = (input.financeEntries || []).reduce((sum, entry) => sum + (isIncomeType(entry.type) ? Number(entry.amount || 0) : 0), 0);
  const expense = (input.financeEntries || []).reduce((sum, entry) => sum + (isExpenseType(entry.type) ? Number(entry.amount || 0) : 0), 0);
  const linkedPurchaseCount = (input.purchaseOrders || []).filter((row) => String(row.linkedSalesNo || '').trim()).length;
  const lowStockCount = lowStockProducts.length;
  const inventoryHealth = input.totals.products ? Math.round((1 - lowStockCount / input.totals.products) * 100) : 100;
  const linkRate = input.totals.salesOrders ? Math.round((linkedPurchaseCount / input.totals.salesOrders) * 100) : 0;
  const shipmentCoverage = input.totals.purchaseOrders ? Math.round((input.totals.shipments / input.totals.purchaseOrders) * 100) : 0;
  const netCashPercent = income > 0 ? Math.round(Math.max(income - expense, 0) / income * 100) : 0;
  const netCash = income - expense;

  return {
    totals: input.totals,
    kpis: [
      { label: '客户覆盖', value: input.totals.customers, hint: '当前录入客户档案', tone: 'light-blue' },
      { label: '订单联动', value: input.totals.salesOrders + input.totals.purchaseOrders, hint: '销售 + 采购全链路', tone: 'light-teal' },
      { label: '库存预警', value: lowStockCount, hint: '需优先补货 SKU', tone: 'light-purple' },
      { label: '资金净额', value: netCash, hint: '后端收支汇总', tone: 'light-grey' }
    ],
    financeTrend: {
      labels: financeLabels,
      income: financeLabels.map((label) => financeIncome.get(label) || 0),
      expense: financeLabels.map((label) => financeExpense.get(label) || 0)
    },
    deliveryTrend: {
      labels: deliveryLabels,
      sales: deliveryLabels.map((label) => salesMap.get(label) || 0),
      purchase: deliveryLabels.map((label) => purchaseMap.get(label) || 0),
      shipment: deliveryLabels.map((label) => shipmentMap.get(label) || 0)
    },
    flowRows,
    lowStockRows,
    healthMetrics: [
      { label: '库存健康度', value: `${inventoryHealth}%`, percent: inventoryHealth, note: `${lowStockCount} 个 SKU 低于预警`, tone: 'tone-emerald' },
      { label: '采购联动率', value: `${linkRate}%`, percent: linkRate, note: `${linkedPurchaseCount}/${input.totals.salesOrders || 0} 销售单已挂采购`, tone: 'tone-blue' },
      { label: '发货覆盖率', value: `${shipmentCoverage}%`, percent: shipmentCoverage, note: `${input.totals.shipments}/${input.totals.purchaseOrders || 0} 采购单进入发货`, tone: 'tone-violet' },
      { label: '净现金留存', value: netCash, percent: netCashPercent, note: `回款 ${income} / 支出 ${expense}`, tone: 'tone-amber' }
    ]
  };
}
