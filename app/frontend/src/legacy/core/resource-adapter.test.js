import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDateValue,
  normalizeResourceRow,
  pickPayload,
  RESOURCE_ALLOWED_FIELDS,
  RESOURCE_DATE_FIELDS
} from './resource-adapter.js';

test('normalizeDateValue keeps yyyy-mm-dd from ISO strings', () => {
  assert.equal(normalizeDateValue('2026-04-26T10:20:30.000Z'), '2026-04-26');
  assert.equal(normalizeDateValue(''), '');
});

test('normalizeResourceRow applies date normalization and sales/finance derived fields', () => {
  const salesRow = normalizeResourceRow('salesOrders', {
    deliveryDate: '2026-04-26T10:20:30.000Z',
    purchaseNo: 'PO-1',
    items: [{ currency: 'USD', exchangeRate: 7.2 }]
  }, RESOURCE_DATE_FIELDS);

  assert.equal(salesRow.deliveryDate, '2026-04-26');
  assert.deepEqual(salesRow.linkedPurchaseNos, ['PO-1']);
  assert.equal(salesRow.itemCurrency, 'USD');
  assert.equal(salesRow.itemExchangeRate, 7.2);

  const financeRow = normalizeResourceRow('financeEntries', {
    linkedPurchaseNo: 'PO-9'
  }, RESOURCE_DATE_FIELDS);

  assert.equal(financeRow.orderNo, 'PO-9');
});

test('pickPayload limits fields and derives sales items and finance links', () => {
  const financePayload = pickPayload('financeEntries', {
    id: 'F001',
    type: '货款',
    orderNo: 'SO-1',
    amount: 100,
    ignored: 'x'
  }, RESOURCE_ALLOWED_FIELDS);

  assert.deepEqual(financePayload, {
    id: 'F001',
    type: 'income',
    amount: 100,
    linkedSalesNo: 'SO-1'
  });

  const financeExpensePayload = pickPayload('financeEntries', {
    id: 'F002',
    type: '物流费',
    orderNo: 'PO-1',
    amount: 50
  }, RESOURCE_ALLOWED_FIELDS);

  assert.deepEqual(financeExpensePayload, {
    id: 'F002',
    type: 'expense',
    amount: 50,
    linkedPurchaseNo: 'PO-1'
  });

  const salesPayload = pickPayload('salesOrders', {
    orderNo: 'SO-1',
    customerId: 'C001',
    itemNo: 1,
    facNo: 'F1',
    itemName: 'Brake Pad',
    itemPic: '/a.png',
    oeNo: 'OEM1',
    itemQty: 3,
    itemCurrency: 'USD',
    itemExchangeRate: 7.2,
    exFactoryPrice: 10,
    totalAmountRmb: 216
  }, RESOURCE_ALLOWED_FIELDS);

  assert.equal(salesPayload.orderNo, 'SO-1');
  assert.equal(salesPayload.customerId, 'C001');
  assert.deepEqual(salesPayload.items, [{
    itemNo: 1,
    facNo: 'F1',
    itemName: 'Brake Pad',
    itemPic: '/a.png',
    oeNo: 'OEM1',
    qty: 3,
    currency: 'USD',
    exchangeRate: 7.2,
    exFactoryPrice: 10,
    totalAmountRmb: 216
  }]);

  const purchasePayload = pickPayload('purchaseOrders', {
    poNo: 'PO-1',
    contractNo: 'PO-1',
    items: [{
      itemNo: 1,
      customerNo: 'C001',
      productName: 'Brake Pad',
      oeNo: 'OEM1',
      qty: 2,
      unitPrice: 12,
      totalAmount: 24
    }]
  }, RESOURCE_ALLOWED_FIELDS);

  assert.deepEqual(purchasePayload, {
    poNo: 'PO-1',
    contractNo: 'PO-1',
    items: [{
      itemNo: 1,
      customerNo: 'C001',
      productName: 'Brake Pad',
      oeNo: 'OEM1',
      qty: 2,
      unitPrice: 12,
      totalAmount: 24
    }]
  });
});
