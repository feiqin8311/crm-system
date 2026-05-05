export function normalizeText(value) {
  return String(value || '').trim();
}

export function sortZhText(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'zh-Hans-CN');
}

export function preferText(...values) {
  for (const value of values) {
    const normalized = normalizeText(value);
    if (normalized) return normalized;
  }
  return '';
}
