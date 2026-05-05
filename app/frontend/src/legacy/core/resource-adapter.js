export const RESOURCE_ENDPOINTS = {
  suppliers: 'suppliers',
  customers: 'customers',
  products: 'products',
  salesOrders: 'salesOrders',
  purchaseOrders: 'purchaseOrders',
  shipments: 'shipments',
  financeEntries: 'financeEntries'
};

export const RESOURCE_ID_FIELDS = {
  suppliers: 'supplierNo',
  customers: 'id',
  products: 'id',
  salesOrders: 'orderNo',
  purchaseOrders: 'poNo',
  shipments: 'shipmentNo',
  financeEntries: 'id'
};

export const RESOURCE_DATE_FIELDS = {
  suppliers: ['createdAt', 'updatedAt', 'deletedAt'],
  customers: ['createdAt', 'updatedAt', 'deletedAt'],
  products: ['updatedAt', 'deletedAt'],
  salesOrders: ['deliveryDate', 'createdAt', 'updatedAt', 'deletedAt'],
  purchaseOrders: ['deliveryDate', 'contractDate', 'createdAt', 'updatedAt', 'deletedAt'],
  shipments: ['shipmentDate', 'deliveryDate', 'createdAt', 'updatedAt', 'deletedAt'],
  financeEntries: ['date', 'createdAt', 'updatedAt', 'deletedAt']
};

export const RESOURCE_ALLOWED_FIELDS = {
  suppliers: ['supplierNo', 'supplierName', 'contactPerson', 'title', 'mobile', 'phone', 'fax', 'address', 'website', 'email', 'qq', 'wechat', 'remarks'],
  customers: ['id', 'customerName', 'phone', 'fax', 'mobile', 'address', 'postalCode', 'contactPerson', 'title', 'communicationMethod', 'followStatus'],
  products: ['id', 'companyNo', 'oemNo', 'vehicleModel', 'productName', 'productImage', 'supplier', 'supplierNo', 'supplierPrice', 'salesPrice', 'productSpec', 'productCategory', 'productClassification', 'remarks', 'grossWeight', 'netWeight', 'boxSpec', 'stockQty', 'stockThreshold', 'status'],
  salesOrders: ['orderNo', 'customerId', 'purchaseNo', 'oemNo', 'salesQty', 'deliveryDate', 'amountRmb', 'paymentTerm', 'status', 'remarks', 'shipToCompany', 'shipToContact', 'shipToAddress', 'shipToCityZip', 'shipToCountry', 'shipToTelephone', 'shipToEmail', 'issuedByCompany', 'issuedByContact', 'issuedByAddress', 'issuedByCityZip', 'issuedByCountry', 'issuedByTelephone', 'issuedByEmail', 'bankBeneficiary', 'bankName', 'bankAccount', 'bankLinkedPo', 'bankCustomerId', 'itemNo', 'facNo', 'itemName', 'itemPic', 'oeNo', 'itemQty', 'exFactoryPrice', 'totalAmountRmb', 'priceTerm', 'bankCharge', 'leadTime', 'shipVia', 'destination', 'buyer', 'seller', 'items'],
  purchaseOrders: ['poNo', 'linkedSalesNo', 'oemNo', 'supplier', 'deliveryDate', 'qty', 'purchaseQty', 'unitPrice', 'totalAmount', 'freight', 'packaging', 'shippingMark', 'remarks', 'state', 'contractNo', 'contractDate', 'buyerName', 'customerNo', 'productName', 'productPic', 'oeNo', 'partyBuyerCompany', 'partySellerCompany', 'partyBuyerAddress', 'partySellerAddress', 'partyBuyerPhone', 'partySellerPhone', 'partyBuyerAgent', 'partySellerAgent', 'partyBuyerStamp', 'partySellerStamp', 'markOemNo', 'markQty', 'markNetWeight', 'markGrossWeight', 'markMeas', 'items'],
  shipments: ['shipmentNo', 'salesNo', 'purchaseNo', 'shipmentDate', 'deliveryDate', 'logisticsCompany', 'trackingNo', 'qty', 'ctns', 'gwTotal', 'cbm', 'remarks'],
  financeEntries: ['id', 'type', 'linkedSalesNo', 'linkedPurchaseNo', 'amount', 'currency', 'exchangeRate', 'collectionFee', 'netAmount', 'date', 'method', 'counterparty', 'notes', 'category']
};

export function normalizeDateValue(value) {
  if (!value) return value;
  return String(value).slice(0, 10);
}

export function normalizeResourceRow(resourceKey, row, dateFields = RESOURCE_DATE_FIELDS) {
  const clone = { ...row };
  for (const key of dateFields[resourceKey] || []) {
    if (clone[key]) clone[key] = normalizeDateValue(clone[key]);
  }

  if (resourceKey === 'financeEntries') {
    clone.orderNo = clone.orderNo || clone.linkedSalesNo || clone.linkedPurchaseNo || '';
  }

  if (resourceKey === 'salesOrders') {
    clone.linkedPurchaseNos = Array.isArray(clone.linkedPurchaseNos)
      ? clone.linkedPurchaseNos
      : (clone.purchaseNo ? [clone.purchaseNo] : []);
    const firstItem = Array.isArray(clone.items) ? clone.items[0] : null;
    clone.itemCurrency = clone.itemCurrency || firstItem?.currency || 'RMB';
    clone.itemExchangeRate = clone.itemExchangeRate ?? firstItem?.exchangeRate ?? '';
  }

  return clone;
}

const FINANCE_INCOME_TYPES = new Set(['income', '货款', '收入']);
const FINANCE_EXPENSE_TYPES = new Set(['expense', '物流费', '手续费', '货代费用', '买单费', '包材费']);

function normalizeFinanceType(type) {
  if (FINANCE_INCOME_TYPES.has(type)) return 'income';
  if (FINANCE_EXPENSE_TYPES.has(type)) return 'expense';
  return String(type || '').trim();
}

function isIncomeType(type) {
  return normalizeFinanceType(type) === 'income';
}

function isExpenseType(type) {
  return normalizeFinanceType(type) === 'expense';
}

export function pickPayload(resourceKey, payload, allowedFields = RESOURCE_ALLOWED_FIELDS) {
  const allowed = new Set(allowedFields[resourceKey] || []);
  const clone = {};

  for (const [key, value] of Object.entries(payload || {})) {
    if (allowed.has(key)) clone[key] = value;
  }

  if (resourceKey === 'financeEntries') {
    const orderNo = String(payload.orderNo || '').trim();
    clone.type = normalizeFinanceType(payload.type);
    if (orderNo) {
      if (isIncomeType(payload.type)) clone.linkedSalesNo = orderNo;
      else if (isExpenseType(payload.type)) clone.linkedPurchaseNo = orderNo;
    }
    delete clone.orderNo;
  }

  if (resourceKey === 'salesOrders') {
    const payloadItems = Array.isArray(payload.items) ? payload.items : [{
      itemNo: payload.itemNo === '' ? null : payload.itemNo,
      facNo: payload.facNo || '',
      itemName: payload.itemName || '',
      itemPic: payload.itemPic || '',
      oeNo: payload.oeNo || '',
      qty: payload.itemQty === '' ? null : payload.itemQty,
      currency: payload.itemCurrency || 'RMB',
      exchangeRate: payload.itemExchangeRate === '' ? null : payload.itemExchangeRate,
      exFactoryPrice: payload.exFactoryPrice === '' ? null : payload.exFactoryPrice,
      totalAmountRmb: payload.totalAmountRmb === '' ? null : payload.totalAmountRmb
    }];
    clone.items = payloadItems;
  }

  return clone;
}
