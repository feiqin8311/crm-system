import { pushCsvParam } from '../shared/query.js';
import { sortZhText } from '../shared/text.js';

export function buildProductListParams({ filters, page, pageSize }) {
  const params = new URLSearchParams();
  params.set('page', String(page || 1));
  params.set('pageSize', String(pageSize || 50));
  params.set('sortBy', 'productCategory');
  params.set('sortOrder', 'asc');
  params.set('secondarySortBy', 'productClassification');
  params.set('secondarySortOrder', 'asc');
  params.set('tertiarySortBy', 'productName');
  params.set('tertiarySortOrder', 'asc');
  params.set('quaternarySortBy', 'companyNo');
  params.set('quaternarySortOrder', 'asc');
  params.set('quinarySortBy', 'oemNo');
  params.set('quinarySortOrder', 'asc');

  const companyNo = String(filters?.companyNo || '').trim();
  const oemNo = String(filters?.oemNo || '').trim();
  const productName = String(filters?.productName || '').trim();

  if (companyNo) params.set('companyNoLike', companyNo);
  if (oemNo) params.set('oemNoLike', oemNo);
  if (productName) params.set('productNameLike', productName);

  pushCsvParam(params, 'productCategoryIn', filters?.productCategory);
  pushCsvParam(params, 'supplierNoIn', filters?.supplierNo);

  return params;
}

export function mergeSelectedOptions(selectedValues, apiValues) {
  return [...new Set([...(apiValues || []), ...(selectedValues || [])])]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .sort(sortZhText);
}
