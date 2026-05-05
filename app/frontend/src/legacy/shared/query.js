import { normalizeText } from './text.js';

export function setLikeParam(params, key, value) {
  const normalized = normalizeText(value);
  if (normalized) params.set(key, normalized);
}

export function pushCsvParam(params, key, values) {
  const filtered = (Array.isArray(values) ? values : [])
    .map((value) => normalizeText(value))
    .filter(Boolean);

  if (filtered.length) {
    params.set(key, filtered.join(','));
  }
}
