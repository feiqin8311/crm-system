import { setLikeParam } from '../shared/query.js';

export function buildSalesListParams({ filters, page, pageSize }) {
  const params = new URLSearchParams();
  params.set('page', String(page || 1));
  params.set('pageSize', String(pageSize || 25));
  params.set('sortBy', 'orderNo');
  params.set('sortOrder', 'desc');

  setLikeParam(params, 'orderNoLike', filters?.orderNo);
  setLikeParam(params, 'purchaseNoLike', filters?.purchaseNo);
  setLikeParam(params, 'customerIdLike', filters?.customerId);

  return params;
}

export function buildPurchaseListParams({ filters, page, pageSize }) {
  const params = new URLSearchParams();
  params.set('page', String(page || 1));
  params.set('pageSize', String(pageSize || 25));
  params.set('sortBy', 'poNo');
  params.set('sortOrder', 'desc');

  setLikeParam(params, 'poNoLike', filters?.poNo);
  setLikeParam(params, 'linkedSalesNoLike', filters?.salesNo);
  setLikeParam(params, 'oemNoLike', filters?.oemNo);

  return params;
}

export function buildShipmentListParams({ page, pageSize }) {
  const params = new URLSearchParams();
  params.set('page', String(page || 1));
  params.set('pageSize', String(pageSize || 25));
  params.set('sortBy', 'deliveryDate');
  params.set('sortOrder', 'desc');
  params.set('secondarySortBy', 'shipmentNo');
  params.set('secondarySortOrder', 'desc');
  return params;
}
