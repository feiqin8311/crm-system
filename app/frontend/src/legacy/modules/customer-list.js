import { normalizeText, preferText, sortZhText } from '../shared/text.js';

function assignField(target, key, value, overwrite) {
  const normalized = normalizeText(value);
  if (!normalized) return;
  if (overwrite || !normalizeText(target[key])) {
    target[key] = normalized;
  }
}

export function buildCustomerSelectOptions(customers) {
  return (Array.isArray(customers) ? customers : [])
    .map((item) => {
      const id = normalizeText(item?.id);
      const contact = preferText(item?.customerName, item?.contactPerson, item?.phone, item?.mobile);
      return {
        value: id,
        label: contact ? `${id} · ${contact}` : id
      };
    })
    .filter((item) => item.value)
    .sort((a, b) => sortZhText(a.value, b.value));
}

export function getDefaultSalesCustomerId(customers) {
  return buildCustomerSelectOptions(customers)[0]?.value || '';
}

export function syncSalesCustomerFields(draft, customers, options = {}) {
  const customerId = normalizeText(draft?.customerId);
  const next = { customerId };
  const customer = (Array.isArray(customers) ? customers : [])
    .find((item) => normalizeText(item?.id) === customerId);

  if (!customer) {
    for (const key of ['shipToCompany', 'shipToContact', 'shipToAddress', 'shipToCityZip', 'shipToTelephone']) {
      const value = normalizeText(draft?.[key]);
      if (value) next[key] = value;
    }
    return next;
  }

  const overwrite = !!options.overwrite;
  assignField(next, 'shipToCompany', draft?.shipToCompany, true);
  assignField(next, 'shipToContact', draft?.shipToContact, true);
  assignField(next, 'shipToAddress', draft?.shipToAddress, true);
  assignField(next, 'shipToCityZip', draft?.shipToCityZip, true);
  assignField(next, 'shipToTelephone', draft?.shipToTelephone, true);

  assignField(next, 'shipToCompany', preferText(customer.customerName, `客户 ${customer.id}`), overwrite);
  assignField(next, 'shipToContact', customer.contactPerson, overwrite);
  assignField(next, 'shipToAddress', customer.address, overwrite);
  assignField(next, 'shipToCityZip', customer.postalCode, overwrite);
  assignField(next, 'shipToTelephone', preferText(customer.phone, customer.mobile), overwrite);

  return next;
}

export function validateSalesOrderDraft(draft, customers) {
  const customerId = normalizeText(draft?.customerId);
  const customerRows = Array.isArray(customers) ? customers : [];

  if (!customerRows.length) {
    return '请先新建客户档案，再保存销售订单。';
  }

  if (!customerId) {
    return '请选择已存在的客户档案后再保存销售订单。';
  }

  const exists = customerRows.some((item) => normalizeText(item?.id) === customerId);
  return exists ? '' : '请选择已存在的客户档案后再保存销售订单。';
}
