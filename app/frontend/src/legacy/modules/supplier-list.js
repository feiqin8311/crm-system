import { renderRowActionButtonsHtml } from '../ui/action-buttons.js';
import { pushCsvParam, setLikeParam } from '../shared/query.js';
import { normalizeText, sortZhText } from '../shared/text.js';

export function buildSupplierListParams({ filters, page, pageSize }) {
  const params = new URLSearchParams();
  params.set('page', String(page || 1));
  params.set('pageSize', String(pageSize || 25));
  params.set('sortBy', 'supplierNo');
  params.set('sortOrder', 'asc');
  params.set('secondarySortBy', 'supplierName');
  params.set('secondarySortOrder', 'asc');

  pushCsvParam(params, 'supplierNoIn', filters?.supplierNo);
  pushCsvParam(params, 'supplierNameIn', filters?.supplierName);
  setLikeParam(params, 'contactPersonLike', filters?.contactPerson);
  setLikeParam(params, 'phoneLike', filters?.phone);
  setLikeParam(params, 'mobileLike', filters?.mobile);

  return params;
}

export function syncProductSupplierFields(draft, suppliers, changedField) {
  const current = {
    supplierNo: normalizeText(draft?.supplierNo),
    supplier: normalizeText(draft?.supplier)
  };
  const rows = Array.isArray(suppliers) ? suppliers : [];

  if (changedField === 'supplierNo') {
    const match = rows.find((item) => normalizeText(item?.supplierNo) === current.supplierNo);
    if (match) {
      return {
        supplierNo: normalizeText(match.supplierNo),
        supplier: normalizeText(match.supplierName)
      };
    }
    return current;
  }

  if (changedField === 'supplier') {
    const match = rows.find((item) => normalizeText(item?.supplierName) === current.supplier);
    if (match) {
      return {
        supplierNo: normalizeText(match.supplierNo),
        supplier: normalizeText(match.supplierName)
      };
    }
  }

  return current;
}

export function buildSupplierSelectOptions(suppliers) {
  const rows = (Array.isArray(suppliers) ? suppliers : [])
    .map((item) => ({
      supplierNo: normalizeText(item?.supplierNo),
      supplierName: normalizeText(item?.supplierName)
    }))
    .filter((item) => item.supplierNo || item.supplierName)
    .sort((a, b) => sortZhText(a.supplierNo, b.supplierNo) || sortZhText(a.supplierName, b.supplierName));

  const seenSupplierNos = new Set();
  const seenSupplierNames = new Set();
  const supplierNoOptions = [];
  const supplierNameOptions = [];

  for (const item of rows) {
    if (item.supplierNo && !seenSupplierNos.has(item.supplierNo)) {
      seenSupplierNos.add(item.supplierNo);
      supplierNoOptions.push({
        value: item.supplierNo,
        label: item.supplierName ? `${item.supplierNo} · ${item.supplierName}` : item.supplierNo
      });
    }
    if (item.supplierName && !seenSupplierNames.has(item.supplierName)) {
      seenSupplierNames.add(item.supplierName);
      supplierNameOptions.push({
        value: item.supplierName,
        label: item.supplierNo ? `${item.supplierName} · ${item.supplierNo}` : item.supplierName
      });
    }
  }

  supplierNameOptions.sort((a, b) => sortZhText(a.value, b.value));

  return { supplierNoOptions, supplierNameOptions };
}

export function buildSupplierFilterOptions(suppliers) {
  const rows = Array.isArray(suppliers) ? suppliers : [];
  const supplierNo = [...new Set(rows.map((item) => normalizeText(item?.supplierNo)).filter(Boolean))]
    .sort(sortZhText);
  const supplierName = [...new Set(rows.map((item) => normalizeText(item?.supplierName)).filter(Boolean))]
    .sort(sortZhText);

  return { supplierNo, supplierName };
}

export function renderSupplierActionButtonsHtml(supplierNo) {
  return renderRowActionButtonsHtml(normalizeText(supplierNo), '供应商');
}
