import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeText, preferText, sortZhText } from './text.js';

test('normalizeText trims nullable values into stable strings', () => {
  assert.equal(normalizeText(null), '');
  assert.equal(normalizeText(undefined), '');
  assert.equal(normalizeText('  A-1001  '), 'A-1001');
});

test('preferText returns the first non-empty normalized value', () => {
  assert.equal(preferText('', '  ', 'Alpha Parts', 'Beta'), 'Alpha Parts');
  assert.equal(preferText(null, undefined, ''), '');
});

test('sortZhText compares text with zh locale semantics', () => {
  const values = ['浙B', 'A-1', '浙A'];
  values.sort(sortZhText);
  assert.deepEqual(values, ['浙A', '浙B', 'A-1']);
});
