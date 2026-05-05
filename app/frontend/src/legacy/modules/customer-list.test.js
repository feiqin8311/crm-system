import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomerSelectOptions,
  getDefaultSalesCustomerId,
  syncSalesCustomerFields,
  validateSalesOrderDraft
} from './customer-list.js';

test('buildCustomerSelectOptions turns customer rows into sorted select options', () => {
  const options = buildCustomerSelectOptions([
    { id: 'C002', customerName: 'Beta Trading', contactPerson: 'Bob', phone: '2222' },
    { id: 'C001', customerName: 'Alpha Parts', contactPerson: 'Alice', mobile: '1380000' }
  ]);

  assert.deepEqual(options, [
    { value: 'C001', label: 'C001 · Alpha Parts' },
    { value: 'C002', label: 'C002 · Beta Trading' }
  ]);
});

test('getDefaultSalesCustomerId returns first sorted customer id or empty string', () => {
  assert.equal(
    getDefaultSalesCustomerId([
      { id: 'C002', customerName: 'Beta Trading' },
      { id: 'C001', customerName: 'Alpha Parts' }
    ]),
    'C001'
  );

  assert.equal(getDefaultSalesCustomerId([]), '');
});

test('syncSalesCustomerFields fills ship-to fields from customer archive', () => {
  const customers = [
    {
      id: 'C001',
      customerName: 'Alpha Parts',
      contactPerson: 'Alice',
      phone: '0577-1111',
      mobile: '1380000',
      address: 'Wenzhou Road',
      postalCode: '325200'
    }
  ];

  assert.deepEqual(
    syncSalesCustomerFields({ customerId: 'C001' }, customers, { overwrite: true }),
    {
      customerId: 'C001',
      shipToCompany: 'Alpha Parts',
      shipToContact: 'Alice',
      shipToAddress: 'Wenzhou Road',
      shipToCityZip: '325200',
      shipToTelephone: '0577-1111'
    }
  );

  assert.deepEqual(
    syncSalesCustomerFields({
      customerId: 'C001',
      shipToCompany: '自定义公司',
      shipToContact: '自定义联系人'
    }, customers, { overwrite: false }),
    {
      customerId: 'C001',
      shipToCompany: '自定义公司',
      shipToContact: '自定义联系人',
      shipToAddress: 'Wenzhou Road',
      shipToCityZip: '325200',
      shipToTelephone: '0577-1111'
    }
  );
});

test('validateSalesOrderDraft requires an existing customer archive entry before saving', () => {
  assert.equal(
    validateSalesOrderDraft({ orderNo: 'SO-1001', customerId: '' }, []),
    '请先新建客户档案，再保存销售订单。'
  );

  assert.equal(
    validateSalesOrderDraft({ orderNo: 'SO-1001', customerId: 'C404' }, [{ id: 'C001', customerName: 'Alpha Parts' }]),
    '请选择已存在的客户档案后再保存销售订单。'
  );

  assert.equal(
    validateSalesOrderDraft({ orderNo: 'SO-1001', customerId: 'C001' }, [{ id: 'C001', customerName: 'Alpha Parts' }]),
    ''
  );
});
