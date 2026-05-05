import test from 'node:test';
import assert from 'node:assert/strict';
import { renderRowActionButtonsHtml } from './action-buttons.js';

test('renderRowActionButtonsHtml renders compact icon buttons with escaped ids and labels', () => {
  const markup = renderRowActionButtonsHtml('"A&B"', '客户');

  assert.match(markup, /row-action-btn/);
  assert.match(markup, /data-edit="&quot;A&amp;B&quot;"/);
  assert.match(markup, /data-del="&quot;A&amp;B&quot;"/);
  assert.match(markup, /aria-label="编辑客户"/);
  assert.match(markup, /aria-label="删除客户"/);
  assert.match(markup, /title="编辑"/);
  assert.match(markup, /title="删除"/);
  assert.match(markup, /ph ph-pencil-simple/);
  assert.match(markup, /ph ph-trash/);
});
