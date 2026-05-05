import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyStore,
  createLegacyResourceState,
  listStateForModule,
  currentRowsForModule
} from './resource-state.js';

test('createEmptyStore initializes all CRM resource collections', () => {
  assert.deepEqual(createEmptyStore(), {
    suppliers: [],
    customers: [],
    products: [],
    salesOrders: [],
    purchaseOrders: [],
    shipments: [],
    financeEntries: []
  });
});

test('createLegacyResourceState returns isolated mutable buckets', () => {
  const state = createLegacyResourceState((value) => value);

  assert.equal(state.storeReady, false);
  assert.equal(state.bootstrapError, '');
  assert.equal(state.productListState.optionsLoaded, false);
  assert.equal(state.dashboardState.loaded, false);
  assert.ok(state.detailRecordCache.salesOrders instanceof Map);
});

test('listStateForModule and currentRowsForModule read list buckets consistently', () => {
  const state = createLegacyResourceState((value) => value);
  state.salesListState.rows = [{ orderNo: 'SO-1' }];
  state.store.customers = [{ id: 'C001' }];

  assert.equal(listStateForModule('salesOrders', state), state.salesListState);
  assert.deepEqual(currentRowsForModule('salesOrders', state), [{ orderNo: 'SO-1' }]);
  assert.deepEqual(currentRowsForModule('customers', state), [{ id: 'C001' }]);
});
