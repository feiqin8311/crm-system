import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type ResourceName = 'suppliers' | 'customers' | 'products' | 'salesOrders' | 'purchaseOrders' | 'shipments' | 'financeEntries';

type ResourceConfig = {
  delegate: keyof PrismaClient;
  idField: string;
  searchFields: string[];
  filterFields: string[];
  include?: Record<string, unknown>;
  itemModel?: keyof PrismaClient;
  itemForeignKey?: string;
  itemResponseKey?: string;
  serializer?: (row: Record<string, unknown>) => Record<string, unknown>;
};

type ExportResult = {
  filename: string;
  contentType: string;
  buffer: Buffer;
};

const RESOURCE_CONFIGS: Record<ResourceName, ResourceConfig> = {
  suppliers: {
    delegate: 'supplier',
    idField: 'supplierNo',
    searchFields: ['supplierNo', 'supplierName', 'contactPerson', 'title', 'mobile', 'phone', 'fax', 'address', 'website', 'email', 'qq', 'wechat', 'remarks'],
    filterFields: ['supplierNo', 'supplierName', 'contactPerson', 'title', 'phone', 'mobile'],
    serializer: (row) => ({ ...row })
  },
  customers: {
    delegate: 'customer',
    idField: 'id',
    searchFields: ['id', 'customerName', 'phone', 'fax', 'mobile', 'address', 'postalCode', 'contactPerson', 'title', 'communicationMethod'],
    filterFields: ['followStatus', 'customerName', 'contactPerson', 'title', 'communicationMethod'],
    serializer: (row) => ({ ...row })
  },
  products: {
    delegate: 'product',
    idField: 'id',
    searchFields: ['companyNo', 'oemNo', 'vehicleModel', 'productName', 'supplier', 'supplierNo', 'productSpec', 'productCategory', 'productClassification', 'remarks', 'boxSpec'],
    filterFields: ['oemNo', 'vehicleModel', 'productName', 'supplier', 'supplierNo', 'productCategory', 'productClassification', 'status'],
    serializer: (row) => ({
      ...row,
      stockWarning: Number(row.stockQty ?? 0) < Number(row.stockThreshold ?? 0)
    })
  },
  salesOrders: {
    delegate: 'salesOrder',
    idField: 'orderNo',
    searchFields: ['orderNo', 'customerId', 'purchaseNo', 'oemNo', 'paymentTerm', 'remarks', 'shipToCompany', 'shipToContact', 'facNo', 'itemName', 'oeNo'],
    filterFields: ['customerId', 'purchaseNo', 'oemNo', 'status', 'deliveryDate'],
    include: {
      customer: true,
      items: true,
      purchaseOrders: {
        select: { poNo: true }
      },
      shipments: {
        select: { shipmentNo: true }
      }
    },
    itemModel: 'salesOrderItem',
    itemForeignKey: 'salesOrderNo',
    itemResponseKey: 'items',
    serializer: (row) => ({
      ...row,
      linkedPurchaseNos: Array.isArray(row.purchaseOrders) && row.purchaseOrders.length
        ? row.purchaseOrders.map((purchase: any) => purchase.poNo)
        : (row.purchaseNo ? [row.purchaseNo] : []),
      deliveryWarning: warningLevel(row.deliveryDate as string | Date | undefined),
      purchaseOrders: undefined
    })
  },
  purchaseOrders: {
    delegate: 'purchaseOrder',
    idField: 'poNo',
    searchFields: ['poNo', 'linkedSalesNo', 'oemNo', 'supplier', 'packaging', 'shippingMark', 'remarks', 'buyerName', 'productName', 'oeNo'],
    filterFields: ['linkedSalesNo', 'oemNo', 'supplier', 'state', 'deliveryDate'],
    include: {
      salesOrder: true,
      items: true,
      shipments: {
        select: { shipmentNo: true }
      }
    },
    itemModel: 'purchaseOrderItem',
    itemForeignKey: 'purchaseOrderNo',
    itemResponseKey: 'items',
    serializer: (row) => ({
      ...row,
      linkedSalesNo: (row as any).linkedSalesNo ?? (row as any).salesOrder?.orderNo ?? '',
      deliveryWarning: warningLevel(row.deliveryDate as string | Date | undefined),
      salesOrder: undefined
    })
  },
  shipments: {
    delegate: 'shipment',
    idField: 'shipmentNo',
    searchFields: ['shipmentNo', 'salesNo', 'purchaseNo', 'logisticsCompany', 'trackingNo', 'remarks'],
    filterFields: ['salesNo', 'purchaseNo', 'deliveryDate'],
    include: {
      salesOrder: true,
      purchaseOrder: true,
      items: true
    },
    itemModel: 'shipmentItem',
    itemForeignKey: 'shipmentNo',
    itemResponseKey: 'items',
    serializer: (row) => ({
      ...row,
      deliveryWarning: warningLevel(row.deliveryDate as string | Date | undefined)
    })
  },
  financeEntries: {
    delegate: 'financeEntry',
    idField: 'id',
    searchFields: ['id', 'type', 'category', 'linkedSalesNo', 'linkedPurchaseNo', 'amount', 'currency', 'method', 'counterparty', 'notes'],
    filterFields: ['type', 'currency', 'method', 'date', 'linkedSalesNo', 'linkedPurchaseNo'],
    include: {
      salesOrder: true,
      purchaseOrder: true
    },
    serializer: (row) => ({
      ...row,
      orderNo: row.linkedSalesNo || row.linkedPurchaseNo || ''
    })
  }
};

function warningLevel(dateLike?: string | Date) {
  if (!dateLike) return 'normal';
  const date = typeof dateLike === 'string' ? new Date(dateLike) : dateLike;
  if (Number.isNaN(date.getTime())) return 'normal';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.ceil((target.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 3) return 'upcoming';
  return 'normal';
}

function toNumber(value: unknown) {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = Number(value);
  if (Number.isNaN(parsed)) return undefined;
  return parsed;
}

function toNullableNumber(value: unknown) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  if (Number.isNaN(parsed)) return null;
  return parsed;
}

function toDate(value: unknown) {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function normalizeSearchValue(value: unknown) {
  return String(value ?? '').trim();
}

function normalizeQueryList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => normalizeQueryList(item));
  }
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeQueryValue(value: unknown) {
  if (Array.isArray(value)) return normalizeSearchValue(value[0]);
  return normalizeSearchValue(value);
}

function escapeCsv(value: unknown) {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

@Injectable()
export class ResourcesService {
  constructor(private readonly prisma: PrismaService) {}

  private configFor(resource: string) {
    const key = resource as ResourceName;
    const config = RESOURCE_CONFIGS[key];
    if (!config) {
      throw new NotFoundException(`Unknown resource: ${resource}`);
    }
    return config;
  }

  private delegate(resource: ResourceName) {
    return (this.prisma as unknown as Record<string, any>)[RESOURCE_CONFIGS[resource].delegate as string];
  }

  private buildWhere(resource: ResourceName, query: Record<string, string>) {
    const config = RESOURCE_CONFIGS[resource];
    const where: Record<string, unknown> = { deletedAt: null };
    const q = normalizeQueryValue(query.q);

    if (q) {
      where.OR = config.searchFields.map((field) => ({
        [field]: { contains: q, mode: 'insensitive' }
      }));
    }

    for (const field of config.filterFields) {
      const value = query[field];
      if (value === undefined || value === '') continue;
      where[field] = field.toLowerCase().includes('date') ? toDate(value) : value;
    }

    const searchableFields = new Set([config.idField, ...config.searchFields, ...config.filterFields]);
    for (const [queryKey, rawValue] of Object.entries(query)) {
      if (queryKey.endsWith('Like')) {
        const field = queryKey.slice(0, -4);
        const value = normalizeQueryValue(rawValue);
        if (!value || !searchableFields.has(field)) continue;
        where[field] = { contains: value, mode: 'insensitive' };
      }

      if (queryKey.endsWith('In')) {
        const field = queryKey.slice(0, -2);
        const values = normalizeQueryList(rawValue);
        if (!values.length || !searchableFields.has(field)) continue;
        where[field] = values.length === 1 ? values[0] : { in: values };
      }
    }

    return where;
  }

  private buildOrderBy(resource: ResourceName, query: Record<string, string>) {
    const config = RESOURCE_CONFIGS[resource];
    const sortableFields = new Set([config.idField, ...config.searchFields, ...config.filterFields]);
    const orderKeys = [
      ['sortBy', 'sortOrder'],
      ['secondarySortBy', 'secondarySortOrder'],
      ['tertiarySortBy', 'tertiarySortOrder'],
      ['quaternarySortBy', 'quaternarySortOrder'],
      ['quinarySortBy', 'quinarySortOrder']
    ] as const;

    const orderBy = orderKeys
      .map(([fieldKey, orderKey]) => {
        const field = normalizeQueryValue(query[fieldKey]);
        if (!field || !sortableFields.has(field)) return null;
        const direction = normalizeQueryValue(query[orderKey]) === 'desc' ? 'desc' : 'asc';
        return { [field]: direction };
      })
      .filter(Boolean) as Array<Record<string, 'asc' | 'desc'>>;

    if (orderBy.length) return orderBy;

    const sortBy = query.sortBy || config.idField;
    const sortOrder = (query.sortOrder || 'desc') === 'asc' ? 'asc' : 'desc';
    return [{ [sortBy]: sortOrder }];
  }

  private preparePayload(resource: ResourceName, payload: Record<string, unknown>) {
    const config = RESOURCE_CONFIGS[resource];
    const clone: Record<string, unknown> = { ...payload };

    if (config.itemResponseKey && Array.isArray(clone[config.itemResponseKey])) {
      clone[config.itemResponseKey] = clone[config.itemResponseKey];
    }

    for (const key of Object.keys(clone)) {
      if (key.startsWith('stockWarning') || key.startsWith('deliveryWarning')) {
        delete clone[key];
      }
    }

    const numericKeys = [
      'salesPrice', 'grossWeight', 'netWeight', 'stockQty', 'stockThreshold',
      'amountRmb', 'itemQty', 'exFactoryPrice', 'totalAmountRmb',
      'salesQty', 'qty', 'purchaseQty', 'unitPrice', 'totalAmount', 'freight', 'ctns', 'gwTotal', 'cbm', 'pcsPerCtn',
      'length', 'width', 'height', 'nwPerCtn', 'gwPerCtn', 'nwTotal',
      'exchangeRate', 'collectionFee', 'netAmount'
    ];
    const nullableNumericKeys = ['supplierPrice'];
    const dateKeys = ['deliveryDate', 'shipmentDate', 'contractDate', 'date'];

    for (const key of numericKeys) {
      if (key in clone) {
        const value = toNumber(clone[key]);
        if (value !== undefined) clone[key] = value;
        else delete clone[key];
      }
    }

    for (const key of nullableNumericKeys) {
      if (key in clone) {
        clone[key] = toNullableNumber(clone[key]);
      }
    }

    for (const key of dateKeys) {
      if (key in clone) {
        const value = toDate(clone[key]);
        if (value !== undefined) clone[key] = value;
        else delete clone[key];
      }
    }

    if (resource === 'salesOrders') {
      delete clone.linkedPurchaseNos;
    }

    return clone;
  }

  private async replaceItems(resource: ResourceName, parentKey: string, parentId: string, items: unknown) {
    if (!Array.isArray(items)) return;

    const config = RESOURCE_CONFIGS[resource];
    if (!config.itemModel) return;

    const itemDelegate = (this.prisma as unknown as Record<string, any>)[config.itemModel as string];
    await itemDelegate.deleteMany({ where: { [parentKey]: parentId } });

    if (!items.length) return;

    await itemDelegate.createMany({
      data: items.map((item: Record<string, unknown>) => ({
        ...this.preparePayload(resource, item),
        [parentKey]: parentId
      }))
    });
  }

  async findMany(resource: string, query: Record<string, string>) {
    const config = this.configFor(resource);
    const delegate = this.delegate(resource as ResourceName);
    const where = this.buildWhere(resource as ResourceName, query);
    const page = Math.max(Number(query.page || 1), 1);
    const pageSize = Math.min(Math.max(Number(query.pageSize || 50), 1), 1000);
    const skip = (page - 1) * pageSize;
    const orderBy = this.buildOrderBy(resource as ResourceName, query);

    const [rows, total] = await Promise.all([
      delegate.findMany({
        where,
        include: config.include,
        orderBy,
        skip,
        take: pageSize
      }),
      delegate.count({ where })
    ]);

    return {
      data: rows.map((row: Record<string, unknown>) => this.serialize(resource as ResourceName, row)),
      meta: { page, pageSize, total }
    };
  }

  async findProductOptions() {
    const [categories, supplierNos] = await Promise.all([
      this.prisma.product.findMany({
        where: { deletedAt: null, productCategory: { not: null } },
        distinct: ['productCategory'],
        select: { productCategory: true },
        orderBy: { productCategory: 'asc' }
      }),
      this.prisma.product.findMany({
        where: { deletedAt: null, supplierNo: { not: null } },
        distinct: ['supplierNo'],
        select: { supplierNo: true },
        orderBy: { supplierNo: 'asc' }
      })
    ]);

    return {
      productCategory: categories.map((item) => item.productCategory).filter(Boolean),
      supplierNo: supplierNos.map((item) => item.supplierNo).filter(Boolean)
    };
  }

  async findOne(resource: string, id: string) {
    const config = this.configFor(resource);
    const delegate = this.delegate(resource as ResourceName);
    const row = await delegate.findUnique({
      where: { [config.idField]: id },
      include: config.include
    });

    if (!row) {
      throw new NotFoundException(`${resource}#${id} not found`);
    }

    return this.serialize(resource as ResourceName, row);
  }

  async create(resource: string, payload: Record<string, unknown>) {
    const key = resource as ResourceName;
    const config = this.configFor(resource);
    const delegate = this.delegate(key);
    const prepared = this.preparePayload(key, payload);
    const items = prepared[config.itemResponseKey || 'items'];
    delete prepared[config.itemResponseKey || 'items'];

    const row = await delegate.create({
      data: prepared,
      include: config.include
    });

    if (config.itemModel && Array.isArray(items)) {
      await this.replaceItems(key, config.itemForeignKey!, String((row as Record<string, unknown>)[config.idField]), items);
    }

    return this.findOne(resource, String((row as Record<string, unknown>)[config.idField]));
  }

  async update(resource: string, id: string, payload: Record<string, unknown>) {
    const key = resource as ResourceName;
    const config = this.configFor(resource);
    const delegate = this.delegate(key);
    const prepared = this.preparePayload(key, payload);
    const items = prepared[config.itemResponseKey || 'items'];
    delete prepared[config.itemResponseKey || 'items'];

    await delegate.update({
      where: { [config.idField]: id },
      data: prepared
    });

    if (config.itemModel && Array.isArray(items)) {
      await this.replaceItems(key, config.itemForeignKey!, id, items);
    }

    return this.findOne(resource, id);
  }

  async remove(resource: string, id: string) {
    const key = resource as ResourceName;
    const config = this.configFor(resource);
    const delegate = this.delegate(key);

    await delegate.update({
      where: { [config.idField]: id },
      data: { deletedAt: new Date() }
    });

    return { ok: true };
  }

  async export(resource: string, format: string): Promise<ExportResult> {
    const key = resource as ResourceName;
    const { data } = await this.findMany(key, { page: '1', pageSize: '1000' });

    if (format === 'json') {
      return {
        filename: `${resource}.json`,
        contentType: 'application/json; charset=utf-8',
        buffer: Buffer.from(JSON.stringify(data, null, 2), 'utf8')
      };
    }

    const csv = this.toCsv(data);
    return {
      filename: `${resource}.csv`,
      contentType: 'text/csv; charset=utf-8',
      buffer: Buffer.from(csv, 'utf8')
    };
  }

  private toCsv(rows: Record<string, unknown>[]) {
    if (!rows.length) return '';
    const headers = Object.keys(rows[0]);
    const lines = [headers.map(escapeCsv).join(',')];

    for (const row of rows) {
      lines.push(headers.map((header) => escapeCsv(row[header])).join(','));
    }

    return lines.join('\n');
  }

  private serialize(resource: ResourceName, row: Record<string, unknown>) {
    const config = RESOURCE_CONFIGS[resource];
    const serialized = config.serializer ? config.serializer(row) : { ...row };

    if (resource === 'salesOrders') {
      const purchaseOrders = Array.isArray((row as Record<string, unknown>).purchaseOrders)
        ? (row as Record<string, unknown>).purchaseOrders as Array<Record<string, unknown>>
        : [];
      return {
        ...serialized,
        linkedPurchaseNos: purchaseOrders.map((purchase) => purchase.poNo)
      };
    }

    return serialized;
  }
}
