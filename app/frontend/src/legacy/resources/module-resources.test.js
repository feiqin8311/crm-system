import test from 'node:test';
import assert from 'node:assert/strict';
import { getModuleResourcePlan } from './module-resources.js';

test('getModuleResourcePlan returns unique immediate and background resources', () => {
  assert.deepEqual(getModuleResourcePlan('customers'), {
    immediate: ['customers'],
    background: []
  });

  assert.deepEqual(getModuleResourcePlan('unknown'), {
    immediate: [],
    background: []
  });
});
