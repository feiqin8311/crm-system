import test from 'node:test';
import assert from 'node:assert/strict';
import { pushCsvParam, setLikeParam } from './query.js';

test('setLikeParam stores trimmed text values only', () => {
  const params = new URLSearchParams();
  setLikeParam(params, 'customerIdLike', '  C001  ');
  setLikeParam(params, 'emptyLike', '   ');

  assert.equal(params.get('customerIdLike'), 'C001');
  assert.equal(params.has('emptyLike'), false);
});

test('pushCsvParam normalizes, filters, and joins array values', () => {
  const params = new URLSearchParams();
  pushCsvParam(params, 'supplierNoIn', [' S002 ', '', null, 'S001']);

  assert.equal(params.get('supplierNoIn'), 'S002,S001');
});
