import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProductListParams, mergeSelectedOptions } from './product-list.js';

test('buildProductListParams encodes product filters and sort priorities', () => {
  const params = buildProductListParams({
    filters: {
      companyNo: 'A1301',
      oemNo: 'OEM-1',
      productName: 'Brake',
      productCategory: ['底盘件', '发动机件'],
      supplierNo: ['S001', 'S003']
    },
    page: 2,
    pageSize: 80
  });

  assert.equal(params.get('page'), '2');
  assert.equal(params.get('pageSize'), '80');
  assert.equal(params.get('companyNoLike'), 'A1301');
  assert.equal(params.get('oemNoLike'), 'OEM-1');
  assert.equal(params.get('productNameLike'), 'Brake');
  assert.equal(params.get('productCategoryIn'), '底盘件,发动机件');
  assert.equal(params.get('supplierNoIn'), 'S001,S003');
});

test('mergeSelectedOptions keeps unique non-empty values and sorts them', () => {
  assert.deepEqual(
    mergeSelectedOptions(['S003', '', 'S001'], ['S002', 'S001']),
    ['S001', 'S002', 'S003']
  );
});
