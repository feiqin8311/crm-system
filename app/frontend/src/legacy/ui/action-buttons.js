function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderRowActionButtonsHtml(id, entityLabel = '') {
  const safeId = escapeHtml(id);
  const safeEntityLabel = escapeHtml(entityLabel);
  return `
    <div class="stack action-stack row-action-stack">
      <button class="row-action-btn row-action-btn-edit" type="button" data-edit="${safeId}" title="编辑" aria-label="编辑${safeEntityLabel}">
        <i class="ph ph-pencil-simple" aria-hidden="true"></i>
      </button>
      <button class="row-action-btn row-action-btn-delete" type="button" data-del="${safeId}" title="删除" aria-label="删除${safeEntityLabel}">
        <i class="ph ph-trash" aria-hidden="true"></i>
      </button>
    </div>
  `;
}
