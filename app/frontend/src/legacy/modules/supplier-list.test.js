import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupplierFilterOptions,
  buildSupplierListParams,
  renderSupplierActionButtonsHtml,
  syncProductSupplierFields
} from './supplier-list.js';

test('buildSupplierListParams encodes supplier filters, paging, and default sorting', () => {
  const params = buildSupplierListParams({
    filters: {
      supplierNo: ['S001', 'S003'],
      supplierName: ['Brake House', 'Turbo Works'],
      contactPerson: 'Alice',
      phone: '0577',
      mobile: '138'
    },
    page: 2,
    pageSize: 25
  });

  assert.equal(params.get('page'), '2');
  assert.equal(params.get('pageSize'), '25');
  assert.equal(params.get('sortBy'), 'supplierNo');
  assert.equal(params.get('sortOrder'), 'asc');
  assert.equal(params.get('secondarySortBy'), 'supplierName');
  assert.equal(params.get('secondarySortOrder'), 'asc');
  assert.equal(params.get('supplierNoIn'), 'S001,S003');
  assert.equal(params.get('supplierNameIn'), 'Brake House,Turbo Works');
  assert.equal(params.get('contactPersonLike'), 'Alice');
  assert.equal(params.get('phoneLike'), '0577');
  assert.equal(params.get('mobileLike'), '138');
});

test('buildSupplierFilterOptions deduplicates and sorts supplier filter values', () => {
  const result = buildSupplierFilterOptions([
    { supplierNo: 'S002', supplierName: 'Beta' },
    { supplierNo: 'S001', supplierName: 'Alpha' },
    { supplierNo: 'S001', supplierName: 'Alpha' }
  ]);

  assert.deepEqual(result, {
    supplierNo: ['S001', 'S002'],
    supplierName: ['Alpha', 'Beta']
  });
});

test('syncProductSupplierFields keeps supplier number and name aligned from supplier table', () => {
  const suppliers = [
    { supplierNo: 'V001', supplierName: 'Alpha Parts' },
    { supplierNo: 'V002', supplierName: 'Beta Auto' }
  ];

  assert.deepEqual(
    syncProductSupplierFields({ supplierNo: 'V002', supplier: '' }, suppliers, 'supplierNo'),
    { supplierNo: 'V002', supplier: 'Beta Auto' }
  );

  assert.deepEqual(
    syncProductSupplierFields({ supplierNo: '', supplier: 'Alpha Parts' }, suppliers, 'supplier'),
    { supplierNo: 'V001', supplier: 'Alpha Parts' }
  );

  assert.deepEqual(
    syncProductSupplierFields({ supplierNo: 'X999', supplier: 'Unknown' }, suppliers, 'supplierNo'),
    { supplierNo: 'X999', supplier: 'Unknown' }
  );
});

test('renderSupplierActionButtonsHtml returns compact icon buttons with accessible labels', () => {
  const markup = renderSupplierActionButtonsHtml('S001');

  assert.match(markup, /row-action-btn/);
  assert.match(markup, /aria-label="编辑供应商"/);
  assert.match(markup, /title="编辑"/);
  assert.match(markup, /data-edit="S001"/);
  assert.match(markup, /ph ph-pencil-simple/);
  assert.match(markup, /aria-label="删除供应商"/);
  assert.match(markup, /title="删除"/);
  assert.match(markup, /data-del="S001"/);
  assert.match(markup, /ph ph-trash/);
});
