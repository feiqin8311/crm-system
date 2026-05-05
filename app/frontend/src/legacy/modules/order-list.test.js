import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPurchaseListParams,
  buildSalesListParams,
  buildShipmentListParams
} from './order-list.js';

test('buildSalesListParams encodes sales filters with stable defaults', () => {
  const params = buildSalesListParams({
    filters: { orderNo: 'SO', purchaseNo: 'PO', customerId: 'C001' },
    page: 3,
    pageSize: 20
  });

  assert.equal(params.get('page'), '3');
  assert.equal(params.get('pageSize'), '20');
  assert.equal(params.get('sortBy'), 'orderNo');
  assert.equal(params.get('sortOrder'), 'desc');
  assert.equal(params.get('orderNoLike'), 'SO');
  assert.equal(params.get('purchaseNoLike'), 'PO');
  assert.equal(params.get('customerIdLike'), 'C001');
});

test('buildPurchaseListParams encodes purchase filters with stable defaults', () => {
  const params = buildPurchaseListParams({
    filters: { poNo: 'PO', salesNo: 'SO', oemNo: 'OEM' },
    page: 2,
    pageSize: 10
  });

  assert.equal(params.get('page'), '2');
  assert.equal(params.get('pageSize'), '10');
  assert.equal(params.get('sortBy'), 'poNo');
  assert.equal(params.get('sortOrder'), 'desc');
  assert.equal(params.get('poNoLike'), 'PO');
  assert.equal(params.get('linkedSalesNoLike'), 'SO');
  assert.equal(params.get('oemNoLike'), 'OEM');
});

test('buildShipmentListParams configures descending delivery sort', () => {
  const params = buildShipmentListParams({ page: 4, pageSize: 15 });

  assert.equal(params.get('page'), '4');
  assert.equal(params.get('pageSize'), '15');
  assert.equal(params.get('sortBy'), 'deliveryDate');
  assert.equal(params.get('sortOrder'), 'desc');
  assert.equal(params.get('secondarySortBy'), 'shipmentNo');
  assert.equal(params.get('secondarySortOrder'), 'desc');
});
