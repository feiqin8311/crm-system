import { getModuleResourcePlan } from './legacy/resources/module-resources.js';
import { renderRowActionButtonsHtml } from './legacy/ui/action-buttons.js';
import { buildProductListParams, mergeSelectedOptions } from './legacy/modules/product-list.js';
import {
  buildPurchaseListParams,
  buildSalesListParams,
  buildShipmentListParams
} from './legacy/modules/order-list.js';
import {
  buildSupplierFilterOptions,
  buildSupplierListParams,
  renderSupplierActionButtonsHtml,
  buildSupplierSelectOptions,
  syncProductSupplierFields
} from './legacy/modules/supplier-list.js';
import {
  buildCustomerSelectOptions,
  getDefaultSalesCustomerId,
  syncSalesCustomerFields,
  validateSalesOrderDraft
} from './legacy/modules/customer-list.js';
import { buildDashboardViewModel } from './legacy/resources/dashboard-summary.js';
import { apiRequest, apiUrl, FILE_BASE, SIDEBAR_COLLAPSED_KEY, uploadProductImageFile } from './legacy/core/runtime.js';
import {
  RESOURCE_DATE_FIELDS,
  RESOURCE_ENDPOINTS,
  RESOURCE_ID_FIELDS,
  normalizeDateValue,
  normalizeResourceRow,
  pickPayload
} from './legacy/core/resource-adapter.js';
import {
  createLegacyResourceState,
  currentRowsForModule
} from './legacy/core/resource-state.js';

const initialState = createLegacyResourceState(buildDashboardViewModel);
let store = initialState.store;
let storeReady = initialState.storeReady;
let storeLoading = initialState.storeLoading;
let bootstrapError = initialState.bootstrapError;
const loadedResources = initialState.loadedResources;
const loadingResources = initialState.loadingResources;
const productListState = initialState.productListState;
const supplierListState = initialState.supplierListState;
const salesListState = initialState.salesListState;
const purchaseListState = initialState.purchaseListState;
const shipmentListState = initialState.shipmentListState;
const dashboardState = initialState.dashboardState;
const detailRecordCache = initialState.detailRecordCache;

function primeDetailCache(moduleKey, rows) {
  const cache = detailRecordCache[moduleKey];
  const idField = RESOURCE_ID_FIELDS[moduleKey];
  if (!cache || !idField || !Array.isArray(rows)) return;

  rows.forEach((row) => {
    const idValue = String(row?.[idField] || '').trim();
    if (!idValue) return;
    cache.set(idValue, row);
  });
}

function findRecordForModule(moduleKey, idValue) {
  const normalizedId = String(idValue || '').trim();
  if (!normalizedId) return null;

  const idField = RESOURCE_ID_FIELDS[moduleKey];
  const pageRow = currentRowsForModule(moduleKey, initialState).find((row) => String(row?.[idField] || '').trim() === normalizedId);
  if (pageRow) return pageRow;

  const cached = detailRecordCache[moduleKey]?.get(normalizedId);
  if (cached) return cached;

  return (store[moduleKey] || []).find((row) => String(row?.[idField] || '').trim() === normalizedId) || null;
}

async function fetchRecordForModule(moduleKey, idValue, options = {}) {
  const normalizedId = String(idValue || '').trim();
  if (!normalizedId) return null;

  if (!options.force) {
    const existing = findRecordForModule(moduleKey, normalizedId);
    if (existing) return existing;
  }

  const resource = RESOURCE_ENDPOINTS[moduleKey];
  const response = await apiRequest(`/${resource}/${encodeURIComponent(normalizedId)}`);
  const row = normalizeResourceRow(moduleKey, response || {});
  primeDetailCache(moduleKey, [row]);
  return row;
}


function renderLoadingState(message = '正在加载真实后端数据...') {
  if (kpiGridEl) kpiGridEl.innerHTML = '';
  contentEl.innerHTML = `
    <div class="analytics-container">
      <div class="minimal-card state-card">
        <div class="state-orb"></div>
        <div>
          <div class="card-title">${sanitize(message)}</div>
          <div class="card-subtitle">连接 PostgreSQL 后端并同步 CRM 数据。</div>
        </div>
      </div>
    </div>
  `;
}

function renderBootstrapError(message) {
  if (kpiGridEl) kpiGridEl.innerHTML = '';
  contentEl.innerHTML = `
    <div class="analytics-container">
      <div class="minimal-card state-card state-card-error">
        <div class="state-orb"></div>
        <div>
          <div class="card-title">数据加载失败</div>
          <div class="card-subtitle">${sanitize(message)}</div>
        </div>
      </div>
    </div>
  `;
}

async function loadResource(resourceKey) {
  const pageSize = 1000;
  let page = 1;
  let rows = [];
  let total = Infinity;

  while (rows.length < total) {
    const response = await apiRequest(`/${RESOURCE_ENDPOINTS[resourceKey]}?page=${page}&pageSize=${pageSize}`);
    const pageRows = Array.isArray(response?.data) ? response.data : [];
    const metaTotal = Number(response?.meta?.total || 0);

    rows = rows.concat(pageRows);
    total = metaTotal || pageRows.length;

    if (!pageRows.length || pageRows.length < pageSize) break;
    page += 1;
  }

  return rows.map((row) => normalizeResourceRow(resourceKey, row));
}

async function ensureResourceLoaded(resourceKey, options = {}) {
  const force = !!options.force;
  if (!force && loadedResources.has(resourceKey)) return store[resourceKey];
  if (!force && loadingResources.has(resourceKey)) return loadingResources.get(resourceKey);

  const loadPromise = (async () => {
    const rows = await loadResource(resourceKey);
    store[resourceKey] = rows;
    loadedResources.add(resourceKey);
    return rows;
  })();

  loadingResources.set(resourceKey, loadPromise);

  try {
    return await loadPromise;
  } finally {
    if (loadingResources.get(resourceKey) === loadPromise) {
      loadingResources.delete(resourceKey);
    }
  }
}

async function ensureResources(resourceKeys, options = {}) {
  const continueOnError = !!options.continueOnError;
  const force = !!options.force;

  for (const resourceKey of resourceKeys) {
    try {
      await ensureResourceLoaded(resourceKey, { force });
    } catch (error) {
      if (!continueOnError) throw error;
      console.warn(`Load ${resourceKey} failed`, error);
      store[resourceKey] = [];
    }
  }
}

function prefetchResources(resourceKeys) {
  resourceKeys.forEach((resourceKey) => {
    if (loadedResources.has(resourceKey) || loadingResources.has(resourceKey)) return;
    void ensureResourceLoaded(resourceKey).catch((error) => {
      console.warn(`Background load ${resourceKey} failed`, error);
    }).finally(() => {
      if (currentModule === 'dashboard') {
        renderModule();
      }
    });
  });
}

async function ensureDashboardSummaryLoaded(options = {}) {
  const force = !!options.force;
  if (dashboardState.loading && !force) return;
  if (dashboardState.loaded && !force) return dashboardState.summary;

  dashboardState.loading = true;
  try {
    const response = await apiRequest('/dashboard/summary');
    dashboardState.summary = buildDashboardViewModel(response);
    dashboardState.loaded = true;
    return dashboardState.summary;
  } finally {
    dashboardState.loading = false;
  }
}

async function ensureModuleData(moduleKey, options = {}) {
  const plan = getModuleResourcePlan(moduleKey);
  storeLoading = true;
  try {
    if (moduleKey === 'dashboard') {
      await ensureDashboardSummaryLoaded({ force: !!options.force });
    }
    await ensureResources(plan.immediate, { continueOnError: !!options.continueOnError });
    storeReady = true;
    bootstrapError = '';
  } finally {
    storeLoading = false;
  }
  prefetchResources(plan.background);
}

function refreshDashboardSummaryInBackground() {
  dashboardState.loaded = false;
  void ensureDashboardSummaryLoaded({ force: true }).catch((error) => {
    console.warn('Background reload dashboard summary failed', error);
  });
}

async function persistRecord(moduleKey, payload) {
  const idField = RESOURCE_ID_FIELDS[moduleKey];
  const resource = RESOURCE_ENDPOINTS[moduleKey];
  const cleanPayload = pickPayload(moduleKey, payload);
  const idValue = String(cleanPayload[idField] || payload[idField] || '').trim();
  const currentId = String(editingId || detailId || idValue).trim();
  const candidateRows = moduleKey === 'products'
    ? [...(productListState.rows || []), ...(store[moduleKey] || [])]
    : currentRowsForModule(moduleKey, initialState);
  const exists = !!currentId && candidateRows.some((row) => String(row[idField]) === currentId);
  if (exists) {
    await apiRequest(`/${resource}/${encodeURIComponent(currentId)}`, {
      method: 'PATCH',
      body: cleanPayload
    });
  } else {
    await apiRequest(`/${resource}`, {
      method: 'POST',
      body: cleanPayload
    });
  }

  if (moduleKey === 'products') {
    loadedResources.delete('products');
    void ensureResourceLoaded('products', { force: true }).catch((error) => {
      console.warn('Background reload products failed', error);
    });
    refreshDashboardSummaryInBackground();
    await ensureProductModuleData({ force: true, forceOptions: true, forceSuppliers: true });
    return;
  }

  if (moduleKey === 'suppliers') {
    await ensureResourceLoaded(moduleKey, { force: true });
    await ensureSupplierModuleData({ force: true });
    return;
  }

  if (moduleKey === 'salesOrders') {
    detailRecordCache.salesOrders.delete(currentId);
    refreshDashboardSummaryInBackground();
    await ensureSalesModuleData({ force: true, forceCustomers: true });
    return;
  }

  if (moduleKey === 'purchaseOrders') {
    detailRecordCache.purchaseOrders.delete(currentId);
    refreshDashboardSummaryInBackground();
    await ensurePurchaseModuleData({ force: true });
    return;
  }

  if (moduleKey === 'shipments') {
    detailRecordCache.shipments.delete(currentId);
    refreshDashboardSummaryInBackground();
    await ensureShipmentModuleData({ force: true });
    return;
  }

  await ensureResourceLoaded(moduleKey, { force: true });
  if (['customers', 'salesOrders', 'purchaseOrders', 'shipments', 'financeEntries'].includes(moduleKey)) {
    refreshDashboardSummaryInBackground();
  }
}

async function deleteRecord(moduleKey, idValue) {
  const resource = RESOURCE_ENDPOINTS[moduleKey];
  await apiRequest(`/${resource}/${encodeURIComponent(idValue)}`, {
    method: 'DELETE'
  });

  if (moduleKey === 'products') {
    loadedResources.delete('products');
    void ensureResourceLoaded('products', { force: true }).catch((error) => {
      console.warn('Background reload products failed', error);
    });
    refreshDashboardSummaryInBackground();
    await ensureProductModuleData({ force: true, forceOptions: true, forceSuppliers: true });
    return;
  }

  if (moduleKey === 'suppliers') {
    await ensureResourceLoaded(moduleKey, { force: true });
    await ensureSupplierModuleData({ force: true });
    return;
  }

  if (moduleKey === 'salesOrders') {
    detailRecordCache.salesOrders.delete(String(idValue || '').trim());
    refreshDashboardSummaryInBackground();
    await ensureSalesModuleData({ force: true, forceCustomers: true });
    return;
  }

  if (moduleKey === 'purchaseOrders') {
    detailRecordCache.purchaseOrders.delete(String(idValue || '').trim());
    refreshDashboardSummaryInBackground();
    await ensurePurchaseModuleData({ force: true });
    return;
  }

  if (moduleKey === 'shipments') {
    detailRecordCache.shipments.delete(String(idValue || '').trim());
    refreshDashboardSummaryInBackground();
    await ensureShipmentModuleData({ force: true });
    return;
  }

  await ensureResourceLoaded(moduleKey, { force: true });
  if (['customers', 'salesOrders', 'purchaseOrders', 'shipments', 'financeEntries'].includes(moduleKey)) {
    refreshDashboardSummaryInBackground();
  }
}

const moduleDefs = [
  { key: 'dashboard', label: '总览', icon: 'ph-chart-pie-slice' },
  { key: 'suppliers', label: '供应商管理', icon: 'ph-handshake' },
  { key: 'customers', label: '客户管理', icon: 'ph-users-three' },
  { key: 'products', label: '产品清单', icon: 'ph-package' },
  { key: 'salesOrders', label: '销售订单', icon: 'ph-file-text' },
  { key: 'purchaseOrders', label: '采购订单', icon: 'ph-shopping-cart' },
  { key: 'shipments', label: '发货管理', icon: 'ph-truck' },
  { key: 'financeEntries', label: '财务流水', icon: 'ph-wallet' }
];

let currentModule = 'dashboard';
let editingId = null;
let detailId = null;
let dialogModule = null;
let detailReadOnly = false;
let pendingDelete = null;
let imagePreviewState = null;
let comboAbort = { abort() {} };
const MOCK_TODAY = '2026-03-14';
const salesFilters = {
  orderNo: '',
  purchaseNo: '',
  customerId: ''
};
let salesPage = 1;
const SALES_PAGE_SIZE = 25;
const purchaseFilters = {
  poNo: '',
  salesNo: '',
  oemNo: ''
};
let purchasePage = 1;
const PURCHASE_PAGE_SIZE = 25;
let shipmentPage = 1;
const SHIPMENT_PAGE_SIZE = 25;
const productFilters = {
  companyNo: '',
  oemNo: '',
  productName: '',
  productCategory: [],
  supplierNo: []
};
let productPage = 1;
const PRODUCT_PAGE_SIZE = 50;
const supplierFilters = {
  supplierNo: [],
  supplierName: [],
  contactPerson: '',
  phone: '',
  mobile: ''
};
let supplierPage = 1;
const SUPPLIER_PAGE_SIZE = 25;
const financeFilters = {
  type: '',
  method: '',
  keyword: ''
};
const EXPORT_PAGE_SIZE = 1000;

function resetProductFilters() {
  productFilters.companyNo = '';
  productFilters.oemNo = '';
  productFilters.productName = '';
  productFilters.productCategory = [];
  productFilters.supplierNo = [];
  productPage = 1;
}

async function loadProductPage(options = {}) {
  const force = !!options.force;
  if (productListState.loading && !force) return;

  productListState.loading = true;
  try {
    const fetchPage = async (page) => {
      const params = buildProductListParams({
        filters: productFilters,
        page,
        pageSize: PRODUCT_PAGE_SIZE
      });
      return apiRequest(`/products?${params.toString()}`);
    };

    let response = await fetchPage(productPage);
    const total = Number(response?.meta?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE));
    if (total > 0 && productPage > totalPages) {
      productPage = totalPages;
      response = await fetchPage(productPage);
    }

    productListState.rows = Array.isArray(response?.data)
      ? response.data.map((row) => normalizeResourceRow('products', row))
      : [];
    productListState.total = Number(response?.meta?.total || 0);
    productListState.loaded = true;
  } finally {
    productListState.loading = false;
  }
}

async function loadSupplierPage(options = {}) {
  const force = !!options.force;
  if (supplierListState.loading && !force) return;

  supplierListState.loading = true;
  try {
    const fetchPage = async (page) => {
      const params = buildSupplierListParams({
        filters: supplierFilters,
        page,
        pageSize: SUPPLIER_PAGE_SIZE
      });
      return apiRequest(`/suppliers?${params.toString()}`);
    };

    let response = await fetchPage(supplierPage);
    const total = Number(response?.meta?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / SUPPLIER_PAGE_SIZE));
    if (total > 0 && supplierPage > totalPages) {
      supplierPage = totalPages;
      response = await fetchPage(supplierPage);
    }

    supplierListState.rows = Array.isArray(response?.data)
      ? response.data.map((row) => normalizeResourceRow('suppliers', row))
      : [];
    supplierListState.total = Number(response?.meta?.total || 0);
    supplierListState.loaded = true;
  } finally {
    supplierListState.loading = false;
  }
}

async function loadSalesPage(options = {}) {
  const force = !!options.force;
  if (salesListState.loading && !force) return;

  salesListState.loading = true;
  try {
    const fetchPage = async (page) => {
      const params = buildSalesListParams({
        filters: salesFilters,
        page,
        pageSize: SALES_PAGE_SIZE
      });
      return apiRequest(`/salesOrders?${params.toString()}`);
    };

    let response = await fetchPage(salesPage);
    const total = Number(response?.meta?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / SALES_PAGE_SIZE));
    if (total > 0 && salesPage > totalPages) {
      salesPage = totalPages;
      response = await fetchPage(salesPage);
    }

    salesListState.rows = Array.isArray(response?.data)
      ? response.data.map((row) => normalizeResourceRow('salesOrders', row))
      : [];
    salesListState.total = Number(response?.meta?.total || 0);
    salesListState.loaded = true;
    primeDetailCache('salesOrders', salesListState.rows);
  } finally {
    salesListState.loading = false;
  }
}

async function loadPurchasePage(options = {}) {
  const force = !!options.force;
  if (purchaseListState.loading && !force) return;

  purchaseListState.loading = true;
  try {
    const fetchPage = async (page) => {
      const params = buildPurchaseListParams({
        filters: purchaseFilters,
        page,
        pageSize: PURCHASE_PAGE_SIZE
      });
      return apiRequest(`/purchaseOrders?${params.toString()}`);
    };

    let response = await fetchPage(purchasePage);
    const total = Number(response?.meta?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / PURCHASE_PAGE_SIZE));
    if (total > 0 && purchasePage > totalPages) {
      purchasePage = totalPages;
      response = await fetchPage(purchasePage);
    }

    purchaseListState.rows = Array.isArray(response?.data)
      ? response.data.map((row) => normalizeResourceRow('purchaseOrders', row))
      : [];
    purchaseListState.total = Number(response?.meta?.total || 0);
    purchaseListState.loaded = true;
    primeDetailCache('purchaseOrders', purchaseListState.rows);
  } finally {
    purchaseListState.loading = false;
  }
}

async function loadShipmentPage(options = {}) {
  const force = !!options.force;
  if (shipmentListState.loading && !force) return;

  shipmentListState.loading = true;
  try {
    const fetchPage = async (page) => {
      const params = buildShipmentListParams({
        page,
        pageSize: SHIPMENT_PAGE_SIZE
      });
      return apiRequest(`/shipments?${params.toString()}`);
    };

    let response = await fetchPage(shipmentPage);
    const total = Number(response?.meta?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / SHIPMENT_PAGE_SIZE));
    if (total > 0 && shipmentPage > totalPages) {
      shipmentPage = totalPages;
      response = await fetchPage(shipmentPage);
    }

    shipmentListState.rows = Array.isArray(response?.data)
      ? response.data.map((row) => normalizeResourceRow('shipments', row))
      : [];
    shipmentListState.total = Number(response?.meta?.total || 0);
    shipmentListState.loaded = true;
    primeDetailCache('shipments', shipmentListState.rows);
  } finally {
    shipmentListState.loading = false;
  }
}

async function loadProductOptions(options = {}) {
  if (productListState.optionsLoaded && !options.force) return;
  const response = await apiRequest('/products/options');
  productListState.options = {
    productCategory: mergeSelectedOptions(
      productFilters.productCategory,
      Array.isArray(response?.productCategory) ? response.productCategory : []
    ),
    supplierNo: mergeSelectedOptions(
      productFilters.supplierNo,
      Array.isArray(response?.supplierNo) ? response.supplierNo : []
    )
  };
  productListState.optionsLoaded = true;
}

async function ensureProductModuleData(options = {}) {
  await Promise.all([
    ensureResourceLoaded('suppliers', { force: !!options.forceSuppliers }),
    loadProductPage({ force: !!options.force }),
    loadProductOptions({ force: !!options.forceOptions })
  ]);
}

async function ensureSupplierModuleData(options = {}) {
  await loadSupplierPage({ force: !!options.force });
}

async function ensureSalesModuleData(options = {}) {
  await Promise.all([
    ensureResourceLoaded('customers', { force: !!options.forceCustomers }),
    loadSalesPage({ force: !!options.force })
  ]);
}

async function ensurePurchaseModuleData(options = {}) {
  await loadPurchasePage({ force: !!options.force });
}

async function ensureShipmentModuleData(options = {}) {
  await loadShipmentPage({ force: !!options.force });
}

async function refreshProductsModule(options = {}) {
  renderLoadingState('正在加载产品数据...');
  try {
    await ensureProductModuleData(options);
    renderModule();
  } catch (error) {
    bootstrapError = error instanceof Error ? error.message : String(error);
    renderBootstrapError(bootstrapError);
  }
}

async function refreshSuppliersModule(options = {}) {
  renderLoadingState('正在加载供应商数据...');
  try {
    await Promise.all([
      ensureResourceLoaded('suppliers', { force: !!options.forceStore }),
      ensureSupplierModuleData({ force: !!options.force })
    ]);
    renderModule();
  } catch (error) {
    bootstrapError = error instanceof Error ? error.message : String(error);
    renderBootstrapError(bootstrapError);
  }
}

async function refreshSalesModule(options = {}) {
  renderLoadingState('正在加载销售订单数据...');
  try {
    await ensureSalesModuleData(options);
    void warmSalesProductCatalog();
    renderModule();
  } catch (error) {
    bootstrapError = error instanceof Error ? error.message : String(error);
    renderBootstrapError(bootstrapError);
  }
}

async function refreshPurchaseModule(options = {}) {
  renderLoadingState('正在加载采购订单数据...');
  try {
    await ensurePurchaseModuleData(options);
    renderModule();
  } catch (error) {
    bootstrapError = error instanceof Error ? error.message : String(error);
    renderBootstrapError(bootstrapError);
  }
}

async function refreshShipmentModule(options = {}) {
  renderLoadingState('正在加载发货数据...');
  try {
    await ensureShipmentModuleData(options);
    renderModule();
  } catch (error) {
    bootstrapError = error instanceof Error ? error.message : String(error);
    renderBootstrapError(bootstrapError);
  }
}

const navItems = [...document.querySelectorAll('.nav-item[data-module]')];
const breadcrumbEl = document.querySelector('#module-breadcrumb');
const kpiGridEl = document.querySelector('#kpi-grid');
const contentEl = document.querySelector('#module-content');
const headerCreateBtn = document.querySelector('#header-create-btn');
const exportBtn = document.querySelector('#export-btn');
const headerFiltersEl = document.querySelector('#header-filters');
const sidebarToggleBtn = document.querySelector('[data-sidebar-toggle]');
const sidebarBackdrop = document.querySelector('[data-sidebar-backdrop]');

function setSidebarOpen(isOpen) {
  document.body.classList.toggle('sidebar-open', isOpen);
}

function setSidebarCollapsed(isCollapsed) {
  document.body.classList.toggle('sidebar-collapsed', isCollapsed);
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, isCollapsed ? '1' : '0');
  } catch (_) {}
}

function loadSidebarCollapsedState() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch (_) {
    return false;
  }
}

const headerCreateDefs = {
  suppliers: '新建供应商',
  customers: '新建客户',
  products: '新建产品',
  salesOrders: '新建销售单',
  purchaseOrders: '新建采购单',
  shipments: '新建发货单',
  financeEntries: '新建流水'
};

const deleteEntityLabels = {
  suppliers: '供应商档案',
  customers: '客户档案',
  products: '产品',
  salesOrders: '销售订单',
  purchaseOrders: '采购订单',
  shipments: '发货记录',
  financeEntries: '财务流水'
};

function daysUntil(dateStr) {
  if (!dateStr) return NaN;
  const normalized = normalizeDateValue(dateStr);
  const now = new Date();
  const target = new Date(`${normalized}T00:00:00`);
  return Math.ceil((target - new Date(now.toDateString())) / 86400000);
}

function warningBadge(dateStr) {
  const diff = daysUntil(dateStr);
  if (Number.isNaN(diff)) return '<span class="badge pending">N/A</span>';
  if (diff < 0) return '<span class="badge overdue">已逾期</span>';
  if (diff <= 3) return '<span class="badge warning">临近</span>';
  return '<span class="badge ok">正常</span>';
}

function stockBadge(product) {
  return product.stockQty < product.stockThreshold
    ? '<span class="badge overdue">库存预警</span>'
    : '<span class="badge ok">库存正常</span>';
}

function productId(product) {
  return product.id || [product.companyNo || '', product.oemNo || product.oe || ''].filter(Boolean).join('::');
}

function productName(product) {
  return product.productName || product.itemName || '';
}

function productImage(product) {
  const imagePath = product.productImage || product.image || '';
  if (!imagePath) return '';
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  const encodedPath = String(imagePath)
    .replace(/^\/+/, '')
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${FILE_BASE}/${encodedPath}`;
}

function formatWeight(value) {
  if (value === null || value === undefined || value === '') return '-';
  return `${value}kg`;
}

function productSearchText(product) {
  return [
    product.companyNo,
    product.aaNo,
    product.oemNo,
    product.oe,
    product.vehicleModel,
    product.application,
    product.productName,
    product.itemName,
    product.supplier,
    product.productSpec,
    product.boxSpec,
    product.productCategory,
    product.productClassification
  ].join('').toLowerCase();
}

function statusBadge(status) {
  if (status === 'overdue') return '<span class="badge warning">逾期</span>';
  if (status === 'upcoming') return '<span class="badge pending">临近</span>';
  if (status === 'normal') return '<span class="badge ok">正常</span>';
  if (status === 'warning') return '<span class="badge warning">预警</span>';
  if (['completed', 'final', 'confirmed'].includes(status)) return '<span class="badge ok">已完成</span>';
  if (['shipping', 'draft'].includes(status)) return '<span class="badge pending">处理中</span>';
  return '<span class="badge warning">待处理</span>';
}

function toCurrency(num) {
  return Number(num || 0).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY', minimumFractionDigits: 0 });
}

function sanitize(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeText(value, fallback = '-') {
  return value === null || value === undefined || value === '' ? fallback : value;
}

function displayText(value, fallback = '-') {
  return sanitize(safeText(value, fallback));
}

function matchFilter(value, keyword) {
  if (!keyword) return true;
  return String(value ?? '').toLowerCase().includes(keyword.toLowerCase());
}

function matchMultiFilter(value, selectedValues) {
  if (!Array.isArray(selectedValues) || !selectedValues.length) return true;
  const normalizedValue = String(value ?? '');
  return selectedValues.includes(normalizedValue);
}

const FINANCE_TYPE_LABELS = {
  income: '货款',
  expense: '物流费'
};
const FINANCE_INCOME_TYPES = new Set(['货款', '收入', 'income']);
const FINANCE_EXPENSE_TYPES = new Set(['物流费', '手续费', '货代费用', '买单费', '包材费', 'expense']);

function displayFinanceType(type) {
  return FINANCE_TYPE_LABELS[type] || type || '-';
}

function isIncomeType(type) {
  return FINANCE_INCOME_TYPES.has(type);
}

function isExpenseType(type) {
  return FINANCE_EXPENSE_TYPES.has(type);
}

function fieldOptions(rows, products, field) {
  const options = new Set();
  rows.forEach((row) => {
    if (row?.[field]) options.add(row[field]);
  });
  products.forEach((row) => {
    if (row?.[field]) options.add(row[field]);
  });
  return [...options].sort();
}

function detailInputValue(value, fallback = '') {
  return sanitize(value === null || value === undefined ? fallback : value);
}

function detailInputControl(field, value, options = {}) {
  const className = ['detail-input', options.inline ? 'detail-input-inline' : '', options.className]
    .filter(Boolean)
    .join(' ');
  const safeValue = detailInputValue(value, options.fallback ?? '');
  const readOnly = detailReadOnly || options.readOnly;
  const readOnlyAttr = readOnly ? 'readonly' : '';
  if (options.type === 'textarea') {
    const rows = options.rows || 2;
    return `<textarea class="${className}" data-field="${field}" rows="${rows}" ${readOnlyAttr}>${safeValue}</textarea>`;
  }
  const type = options.type || 'text';
  return `<input class="${className}" data-field="${field}" type="${type}" value="${safeValue}" ${readOnlyAttr}>`;
}

function formatNumberText(value, fallback = '-') {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString('zh-CN') : safeText(value, fallback);
}

function formatCurrencyText(value, fallback = '-') {
  if (value === null || value === undefined || value === '') return fallback;
  return toCurrency(value);
}

function plainStatus(status) {
  const map = {
    draft: '待处理',
    confirmed: '已确认',
    shipping: '运输中',
    completed: '已完成',
    final: '已完成'
  };
  return map[status] || safeText(status);
}

function customerFollowStatusLabel(status) {
  const map = {
    newCustomer: '新客户',
    sampleSending: '寄样中',
    negotiating: '谈判中',
    wonCustomer: '成交客户',
    repeatCustomer: '返单客户',
    lostCustomer: '流失客户'
  };
  return map[status] || safeText(status);
}

function customerFollowStatusBadge(status) {
  const label = customerFollowStatusLabel(status);
  const toneMap = {
    newCustomer: 'pending',
    sampleSending: 'warning',
    negotiating: 'pending',
    wonCustomer: 'ok',
    repeatCustomer: 'ok',
    lostCustomer: 'overdue'
  };
  return `<span class="badge ${toneMap[status] || 'pending'}">${label}</span>`;
}

function salesSheetLine(label, value, options = {}) {
  const content = options.raw ? (value ?? '-') : sanitize(safeText(value));
  return `
    <div class="sales-sheet-line">
      <div class="sales-sheet-line-label">${label}</div>
      <div class="sales-sheet-line-value">${content}</div>
    </div>
  `;
}

function salesSheetField(label, field, value, options = {}) {
  return `
    <div class="sales-sheet-line">
      <div class="sales-sheet-line-label">${label}</div>
      <div class="sales-sheet-line-value">${detailInputControl(field, value, options)}</div>
    </div>
  `;
}

function salesEditorField(label, fieldConfig, initial = {}) {
  const field = typeof fieldConfig === 'string' ? { name: fieldConfig } : fieldConfig;
  const value = initial?.[field.name] ?? '';
  let input = `<input name="${field.name}" type="${field.type || 'text'}" value="${sanitize(value)}" ${field.required ? 'required' : ''}>`;

  if (field.type === 'select') {
    input = renderFormCombo(field.name, value, field.options || [], field.placeholder || '请选择', { searchable: !!field.searchable });
  } else if (field.type === 'textarea') {
    input = `<textarea name="${field.name}" rows="${field.rows || 2}" ${field.required ? 'required' : ''}>${sanitize(value)}</textarea>`;
  }

  return `
    <div class="sales-sheet-line">
      <div class="sales-sheet-line-label">${label}</div>
      <div class="sales-sheet-line-value sales-sheet-line-value-edit">${input}</div>
    </div>
  `;
}

function defaultSalesOrderItem(item = {}) {
  return {
    productNo: item.productNo ?? '',
    itemNo: item.itemNo ?? '',
    facNo: item.facNo ?? '',
    itemName: item.itemName ?? '',
    itemPic: item.itemPic ?? '',
    oeNo: item.oeNo ?? item.oemNo ?? '',
    currency: item.currency ?? item.itemCurrency ?? 'RMB',
    exchangeRate: item.exchangeRate ?? item.itemExchangeRate ?? '',
    exFactoryPrice: item.exFactoryPrice ?? '',
    qty: item.qty ?? item.itemQty ?? item.salesQty ?? '',
    totalAmountRmb: item.totalAmountRmb ?? ''
  };
}

function salesOrderItemsFromOrder(order = {}) {
  if (Array.isArray(order.items) && order.items.length) {
    return order.items.map((item) => defaultSalesOrderItem(item));
  }
  return [defaultSalesOrderItem(order)];
}

function computeSalesOrderItemAmount(item = {}) {
  const explicit = Number(item.totalAmountRmb);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const qty = Number(item.qty);
  const price = Number(item.exFactoryPrice);
  if (!Number.isFinite(qty) || !Number.isFinite(price)) return 0;
  return qty * price;
}

function formatSalesOrderAmountText(amount) {
  return formatCurrencyText(Number(amount) > 0 ? amount : '');
}

function getSalesProductCatalog() {
  const merged = [...(store.products || []), ...(productListState.rows || [])];
  const seen = new Set();
  return merged.filter((product) => {
    const id = String(product?.id || '').trim();
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function warmSalesProductCatalog() {
  if (loadedResources.has('products')) {
    return Promise.resolve(store.products || []);
  }
  if (loadingResources.has('products')) {
    return loadingResources.get('products');
  }
  return ensureResourceLoaded('products').catch((error) => {
    console.warn('Warm sales product catalog failed', error);
    return [];
  });
}

function buildSalesProductOptions(products = []) {
  return products.map((product) => ({
    value: product.id,
    label: [product.oemNo, product.productName, product.companyNo].filter(Boolean).join(' | ')
  }));
}

function buildSalesProductOptionLabel(product = {}) {
  return [product.oemNo, product.productName, product.companyNo].filter(Boolean).join(' | ');
}

function renderSalesItemProductTrigger(item = {}) {
  const hasProduct = !!(item.productNo || item.oeNo || item.itemName || item.facNo);
  const title = item.oeNo || '选择产品';
  return `
    <button class="sales-item-product-trigger ${hasProduct ? 'is-selected' : ''}" type="button" data-sales-item-open-picker>
      ${hasProduct
        ? `
          <span class="sales-item-product-trigger-main">${sanitize(title)}</span>
        `
        : `
          <span class="sales-item-product-trigger-plus" aria-hidden="true"><i class="ph ph-plus"></i></span>
        `}
    </button>
  `;
}

function applySalesProductToItem(item = {}, product = {}) {
  const nextQty = item.qty ?? '';
  const nextPrice = product.salesPrice ?? product.supplierPrice ?? item.exFactoryPrice ?? '';
  const next = {
    ...item,
    productNo: product.id || item.productNo || '',
    oeNo: product.oemNo || item.oeNo || '',
    facNo: product.companyNo || item.facNo || '',
    itemName: product.productName || item.itemName || '',
    itemPic: product.productImage || item.itemPic || '',
    exFactoryPrice: nextPrice,
    currency: item.currency || 'RMB',
    qty: nextQty
  };
  next.totalAmountRmb = computeSalesOrderItemAmount(next) || '';
  return next;
}

function renderSalesOrderItemEditorRows(items, orderNo) {
  return items.map((item, index) => {
    const computedAmount = item.totalAmountRmb ?? computeSalesOrderItemAmount(item);
    const totalAmount = item.totalAmountRmb === '' ? '' : (computedAmount || '');
    return `
      <tr data-sales-item-row data-row-index="${index}">
        <td><input type="text" value="${sanitize(orderNo || '')}" data-sales-item-field="orderNo" readonly></td>
        <td>
          ${renderSalesItemProductTrigger(item)}
          <input type="hidden" value="${sanitize(item.productNo ?? '')}" data-sales-item-field="productNo">
          <input type="hidden" value="${sanitize(item.oeNo ?? '')}" data-sales-item-field="oeNo">
        </td>
        <td>
          <select data-sales-item-field="currency">
            <option value="RMB" ${item.currency === 'RMB' || !item.currency ? 'selected' : ''}>RMB</option>
            <option value="USD" ${item.currency === 'USD' ? 'selected' : ''}>USD</option>
          </select>
        </td>
        <td><input type="number" value="${sanitize(item.exchangeRate ?? '')}" data-sales-item-field="exchangeRate"></td>
        <td><input type="number" value="${sanitize(item.exFactoryPrice ?? '')}" data-sales-item-field="exFactoryPrice"></td>
        <td><input type="number" value="${sanitize(item.qty ?? '')}" data-sales-item-field="qty"></td>
        <td class="sales-item-row-actions">
          <button class="row-action-btn row-action-btn-edit" type="button" data-sales-item-add title="新增行" aria-label="新增明细行">
            <i class="ph ph-plus" aria-hidden="true"></i>
          </button>
          <button class="row-action-btn row-action-btn-delete" type="button" data-sales-item-remove title="删除行" aria-label="删除明细行">
            <i class="ph ph-trash" aria-hidden="true"></i>
          </button>
          <input type="hidden" value="${sanitize(totalAmount)}" data-sales-item-field="totalAmountRmb">
          <input type="hidden" value="${sanitize(item.itemNo ?? '')}" data-sales-item-field="itemNo">
          <input type="hidden" value="${sanitize(item.facNo ?? '')}" data-sales-item-field="facNo">
          <input type="hidden" value="${sanitize(item.itemName ?? '')}" data-sales-item-field="itemName">
          <input type="hidden" value="${sanitize(item.itemPic ?? '')}" data-sales-item-field="itemPic">
        </td>
      </tr>
    `;
  }).join('');
}

function collectSalesOrderItems(root) {
  const rows = Array.from(root.querySelectorAll('[data-sales-item-row]'));
  return rows.map((row) => {
    const read = (field) => row.querySelector(`[data-sales-item-field="${field}"]`)?.value ?? '';
    const toNumberOrNull = (value) => {
      if (value === '' || value === null || value === undefined) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };

    const qty = toNumberOrNull(read('qty'));
    const exFactoryPrice = toNumberOrNull(read('exFactoryPrice'));
    const totalAmountRmb = toNumberOrNull(read('totalAmountRmb')) ?? computeSalesOrderItemAmount({ qty, exFactoryPrice });

    return {
      productNo: String(read('productNo') || '').trim(),
      itemNo: toNumberOrNull(read('itemNo')),
      facNo: String(read('facNo') || '').trim(),
      itemName: String(read('itemName') || '').trim(),
      itemPic: String(read('itemPic') || '').trim(),
      oeNo: String(read('oeNo') || '').trim(),
      currency: String(read('currency') || 'RMB').trim() || 'RMB',
      exchangeRate: toNumberOrNull(read('exchangeRate')),
      exFactoryPrice,
      qty,
      totalAmountRmb
    };
  }).filter((item) => (
    item.oeNo
    || item.itemName
    || item.facNo
    || item.itemPic
    || item.qty !== null
    || item.exFactoryPrice !== null
    || item.totalAmountRmb
  ));
}

function bindSalesOrderItemEditor(form) {
  if (!form || form.dataset.salesItemsBound === 'true') return;
  const body = form.querySelector('[data-sales-items-body]');
  const totalCell = form.querySelector('[data-sales-items-total]');
  const totalNote = form.querySelector('[data-sales-items-total-note]');
  const picker = form.querySelector('[data-sales-product-picker]');
  const pickerSearch = form.querySelector('[data-sales-product-picker-search]');
  const pickerList = form.querySelector('[data-sales-product-picker-list]');
  if (!body || !totalCell || !totalNote || !picker || !pickerSearch || !pickerList) return;

  form.dataset.salesItemsBound = 'true';
  let pickerRowIndex = null;

  const readRows = () => {
    const items = collectSalesOrderItems(form);
    return items.length ? items : [defaultSalesOrderItem()];
  };

  const updateTotals = () => {
    const amount = readRows().reduce((sum, item) => sum + computeSalesOrderItemAmount(item), 0);
    const text = formatSalesOrderAmountText(amount);
    totalCell.textContent = text || '-';
    totalNote.innerHTML = `Say total amount in RMB: <strong>${displayText(text || '-')}</strong>.`;
  };

  const syncOrderNo = () => {
    const value = form.querySelector('[name="orderNo"]')?.value || '';
    form.querySelectorAll('[data-sales-item-field="orderNo"]').forEach((input) => {
      input.value = value;
    });
  };

  const renderPickerList = (keyword = '') => {
    const normalizedKeyword = String(keyword || '').trim().toLowerCase();
    const products = getSalesProductCatalog()
      .filter((product) => {
        if (!normalizedKeyword) return true;
        const haystack = [
          product.oemNo,
          product.productName,
          product.companyNo,
          product.supplier
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(normalizedKeyword);
      })
      .slice(0, 80);

    pickerList.innerHTML = products.length
      ? products.map((product) => `
        <button class="sales-product-picker-row" type="button" data-sales-product-select="${sanitize(product.id)}">
          <span class="sales-product-picker-image-cell">
            ${product.productImage
              ? `<img src="${sanitize(productImage(product))}" alt="${sanitize(product.productName || product.oemNo || 'product')}">`
              : '<i class="ph ph-package"></i>'}
          </span>
          <span>${sanitize(product.oemNo || '-')}</span>
          <span>${sanitize(product.productName || '-')}</span>
          <span>${sanitize(product.companyNo || '-')}</span>
          <span>${sanitize(product.vehicleModel || '-')}</span>
          <span>${sanitize(product.supplier || '-')}</span>
          <span>${sanitize(product.supplierNo || '-')}</span>
          <span>${sanitize(product.productCategory || '-')}</span>
          <span>${sanitize(product.stockQty ?? '') || '-'}</span>
          <span>${sanitize(product.salesPrice ?? '') || '-'}</span>
        </button>
      `).join('')
      : '<div class="sales-product-picker-empty">No products found</div>';
  };

  const renderPickerLoading = () => {
    pickerList.innerHTML = '<div class="sales-product-picker-empty">Loading products...</div>';
  };

  const closePicker = () => {
    picker.classList.add('is-hidden');
    pickerRowIndex = null;
    pickerSearch.value = '';
  };

  const applyProductToRow = (row, product) => {
    if (!row || !product) return;
    const current = {
      productNo: row.querySelector('[data-sales-item-field="productNo"]')?.value ?? '',
      oeNo: row.querySelector('[data-sales-item-field="oeNo"]')?.value ?? '',
      facNo: row.querySelector('[data-sales-item-field="facNo"]')?.value ?? '',
      itemName: row.querySelector('[data-sales-item-field="itemName"]')?.value ?? '',
      itemPic: row.querySelector('[data-sales-item-field="itemPic"]')?.value ?? '',
      qty: row.querySelector('[data-sales-item-field="qty"]')?.value ?? '',
      currency: row.querySelector('[data-sales-item-field="currency"]')?.value ?? 'RMB',
      exFactoryPrice: row.querySelector('[data-sales-item-field="exFactoryPrice"]')?.value ?? ''
    };
    const next = applySalesProductToItem(current, product);
    row.querySelector('[data-sales-item-field="productNo"]').value = product.id || '';
    row.querySelector('[data-sales-item-field="oeNo"]').value = next.oeNo || '';
    row.querySelector('[data-sales-item-field="facNo"]').value = next.facNo || '';
    row.querySelector('[data-sales-item-field="itemName"]').value = next.itemName || '';
    row.querySelector('[data-sales-item-field="itemPic"]').value = next.itemPic || '';
    row.querySelector('[data-sales-item-field="exFactoryPrice"]').value = next.exFactoryPrice ?? '';
    row.querySelector('[data-sales-item-field="totalAmountRmb"]').value = next.totalAmountRmb ?? '';
    const trigger = row.querySelector('[data-sales-item-open-picker]');
    if (trigger) {
      trigger.classList.add('is-selected');
      trigger.innerHTML = `<span class="sales-item-product-trigger-main">${sanitize(next.oeNo || '选择产品')}</span>`;
    }
    updateTotals();
  };

  const openPicker = async (rowIndex) => {
    pickerRowIndex = rowIndex;
    picker.classList.remove('is-hidden');
    pickerSearch.value = '';
    if (getSalesProductCatalog().length) {
      renderPickerList('');
    } else {
      renderPickerLoading();
      void warmSalesProductCatalog().then(() => {
        if (!picker.classList.contains('is-hidden')) {
          renderPickerList(pickerSearch.value);
        }
      });
    }
    pickerSearch.focus();
  };

  const renderRows = (items) => {
    const orderNo = form.querySelector('[name="orderNo"]')?.value || '';
    body.innerHTML = renderSalesOrderItemEditorRows(items, orderNo);
    updateTotals();
  };

  form.addEventListener('click', (event) => {
    const pickerButton = event.target.closest('[data-sales-item-open-picker]');
    if (pickerButton) {
      const row = pickerButton.closest('[data-sales-item-row]');
      void openPicker(Number(row?.dataset.rowIndex ?? -1));
      return;
    }

    const addButton = event.target.closest('[data-sales-item-add]');
    if (addButton) {
      const items = readRows();
      items.push(defaultSalesOrderItem());
      renderRows(items);
      return;
    }

    const removeButton = event.target.closest('[data-sales-item-remove]');
    if (removeButton) {
      const row = removeButton.closest('[data-sales-item-row]');
      const index = Number(row?.dataset.rowIndex ?? -1);
      const items = readRows().filter((_, itemIndex) => itemIndex !== index);
      renderRows(items.length ? items : [defaultSalesOrderItem()]);
    }

    if (event.target.closest('[data-sales-product-picker-close]')) {
      closePicker();
      return;
    }

    if (event.target === picker) {
      closePicker();
      return;
    }

    const selectProductButton = event.target.closest('[data-sales-product-select]');
    if (selectProductButton && pickerRowIndex !== null && pickerRowIndex >= 0) {
      const product = getSalesProductCatalog()
        .find((item) => String(item.id) === String(selectProductButton.dataset.salesProductSelect || ''));
      const row = form.querySelector(`[data-sales-item-row][data-row-index="${pickerRowIndex}"]`);
      applyProductToRow(row, product);
      closePicker();
    }
  });

  form.addEventListener('input', (event) => {
    if (event.target.matches('[name="orderNo"]')) {
      syncOrderNo();
    }
    if (event.target === pickerSearch) {
      renderPickerList(pickerSearch.value);
      return;
    }
    if (event.target.closest('[data-sales-item-row]')) {
      updateTotals();
    }
  });

  form.addEventListener('change', (event) => {
    if (event.target.closest('[data-sales-item-row]')) {
      updateTotals();
    }
  });

  renderRows(readRows());
  syncOrderNo();
  updateTotals();
}

function salesEditorBody(order, customerOptions = []) {
  const customer = store.customers.find((x) => x.id === order.customerId);
  const linkedPurchaseText = order.purchaseNo ?? (order.linkedPurchaseNos || []).join(', ');
  const shipToCompany = order.shipToCompany ?? (customer ? `客户 ${customer.id}` : order.customerId);
  const shipToContact = order.shipToContact ?? (customer?.contactPerson || '');
  const shipToAddress = order.shipToAddress ?? (customer?.address || '');
  const shipToCityZip = order.shipToCityZip ?? (customer?.postalCode ? `${customer.postalCode}` : '');
  const shipToCountry = order.shipToCountry ?? '';
  const shipToTelephone = order.shipToTelephone ?? (customer?.phone || customer?.mobile || '');
  const shipToEmail = order.shipToEmail ?? '';
  const issuedByCompany = order.issuedByCompany ?? 'CRM System Sales';
  const issuedByContact = order.issuedByContact ?? '';
  const issuedByAddress = order.issuedByAddress ?? '';
  const issuedByCityZip = order.issuedByCityZip ?? '';
  const issuedByCountry = order.issuedByCountry ?? 'China';
  const issuedByTelephone = order.issuedByTelephone ?? '';
  const issuedByEmail = order.issuedByEmail ?? '';
  const bankBeneficiary = order.bankBeneficiary ?? '';
  const bankName = order.bankName ?? '';
  const bankAccount = order.bankAccount ?? '';
  const bankLinkedPo = order.bankLinkedPo ?? linkedPurchaseText;
  const bankCustomerId = order.bankCustomerId ?? order.customerId;
  const items = salesOrderItemsFromOrder(order);
  const totalAmount = items.reduce((sum, item) => sum + computeSalesOrderItemAmount(item), 0);
  const totalAmountText = formatSalesOrderAmountText(totalAmount);

  return `
    <div class="sales-sheet">
      <div class="sales-sheet-parties">
        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">SHIP TO</div>
          <div class="sales-sheet-panel-body single-column">
            ${salesEditorField('Customer ID', { name: 'customerId', required: true, type: 'select', options: customerOptions, placeholder: 'Search customer', searchable: true }, order)}
            ${salesEditorField('Company', { name: 'shipToCompany' }, { ...order, shipToCompany })}
            ${salesEditorField('Contact', { name: 'shipToContact' }, { ...order, shipToContact })}
            ${salesEditorField('Address', { name: 'shipToAddress' }, { ...order, shipToAddress })}
            ${salesEditorField('City,ZIP', { name: 'shipToCityZip' }, { ...order, shipToCityZip })}
            ${salesEditorField('Country', { name: 'shipToCountry' }, { ...order, shipToCountry })}
            ${salesEditorField('Telephone', { name: 'shipToTelephone' }, { ...order, shipToTelephone })}
            ${salesEditorField('Email', { name: 'shipToEmail' }, { ...order, shipToEmail })}
          </div>
        </section>

        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">ISSUED BY</div>
          <div class="sales-sheet-panel-body single-column">
            ${salesEditorField('Company', { name: 'issuedByCompany' }, { ...order, issuedByCompany })}
            ${salesEditorField('Contact', { name: 'issuedByContact' }, { ...order, issuedByContact })}
            ${salesEditorField('Address', { name: 'issuedByAddress' }, { ...order, issuedByAddress })}
            ${salesEditorField('City,ZIP', { name: 'issuedByCityZip' }, { ...order, issuedByCityZip })}
            ${salesEditorField('Country', { name: 'issuedByCountry' }, { ...order, issuedByCountry })}
            ${salesEditorField('Telephone', { name: 'issuedByTelephone' }, { ...order, issuedByTelephone })}
            ${salesEditorField('Email', { name: 'issuedByEmail' }, { ...order, issuedByEmail })}
            ${salesEditorField('NUMBER', { name: 'orderNo', required: true }, order)}
            ${salesEditorField('DATE', { name: 'deliveryDate', type: 'date' }, order)}
          </div>
        </section>
      </div>

      <div class="sales-sheet-table-block">
        <table class="sales-sheet-table">
          <thead>
            <tr>
              <th>销售订单</th>
              <th>OEM编号</th>
              <th>币种</th>
              <th>汇率</th>
              <th>销售价格</th>
              <th>销售数量</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody data-sales-items-body>
            ${renderSalesOrderItemEditorRows(items, order.orderNo)}
          </tbody>
          <tbody>
            <tr class="sales-sheet-total-row">
              <td colspan="6">In Total</td>
              <td data-sales-items-total>${displayText(totalAmountText || '-')}</td>
            </tr>
          </tbody>
        </table>
        <div class="sales-sheet-total-note" data-sales-items-total-note>
          Say total amount in RMB: <strong>${displayText(totalAmountText || '-')}</strong>.
        </div>
      </div>

      <div class="sales-product-picker-backdrop is-hidden" data-sales-product-picker>
        <div class="sales-product-picker-card" role="dialog" aria-modal="true" aria-label="Select product">
          <div class="sales-product-picker-head">
            <div>
              <div class="sales-product-picker-title">Select Product</div>
            </div>
            <button class="icon-btn" type="button" data-sales-product-picker-close aria-label="Close picker"><i class="ph ph-x"></i></button>
          </div>
          <input class="sales-product-picker-search" type="text" placeholder="Search OEM / name / company no." data-sales-product-picker-search>
          <div class="sales-product-picker-table">
            <div class="sales-product-picker-table-head">
              <span>Image</span>
              <span>OEM</span>
              <span>Product</span>
              <span>Company No.</span>
              <span>Vehicle</span>
              <span>Supplier</span>
              <span>Supplier No.</span>
              <span>Category</span>
              <span>Stock</span>
              <span>Price</span>
            </div>
            <div class="sales-product-picker-list" data-sales-product-picker-list></div>
          </div>
        </div>
      </div>

      <div class="sales-sheet-footer">
        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">BANK INFORMATION</div>
          <div class="sales-sheet-panel-body single-column">
            ${salesEditorField('\u00A0', { name: 'bankBeneficiary' }, { ...order, bankBeneficiary })}
            ${salesEditorField('\u00A0', { name: 'bankName' }, { ...order, bankName })}
            ${salesEditorField('\u00A0', { name: 'bankAccount' }, { ...order, bankAccount })}
            ${salesEditorField('\u00A0', { name: 'bankLinkedPo' }, { ...order, bankLinkedPo })}
            ${salesEditorField('\u00A0', { name: 'bankCustomerId' }, { ...order, bankCustomerId })}
          </div>
        </section>

        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">OTHER TERMS</div>
          <div class="sales-sheet-panel-body single-column">
            ${salesEditorField('PaymentTerm', { name: 'paymentTerm' }, order)}
            ${salesEditorField('PriceTerm', { name: 'priceTerm' }, order)}
            ${salesEditorField('BankCharge', { name: 'bankCharge' }, order)}
            ${salesEditorField('LeadTime', { name: 'leadTime' }, order)}
            ${salesEditorField('ShipVia', { name: 'shipVia' }, order)}
            ${salesEditorField('Destination', { name: 'destination' }, order)}
          </div>
        </section>
      </div>

      <div class="detail-buyer-seller">
        <div class="detail-buyer-seller-item">
          <div class="detail-buyer-seller-label">The Buyer</div>
          <div class="detail-buyer-seller-value">
            <input name="buyer" type="text" value="${sanitize(order.buyer ?? '')}">
          </div>
        </div>
        <div class="detail-buyer-seller-item">
          <div class="detail-buyer-seller-label">The Seller</div>
          <div class="detail-buyer-seller-value">
            <input name="seller" type="text" value="${sanitize(order.seller ?? '')}">
          </div>
        </div>
      </div>

      <div class="sales-sheet-panel sales-order-editor-remarks">
        <div class="sales-sheet-panel-title">REMARKS</div>
        <div class="sales-sheet-panel-body single-column">
          ${salesEditorField('Remarks', { name: 'remarks', type: 'textarea', rows: 3 }, order)}
        </div>
      </div>

      <div class="detail-actions sales-order-actions">
        <button class="btn-primary" type="submit">保存</button>
        <button class="btn-secondary" type="button" id="form-reset">取消</button>
      </div>
    </div>
  `;
}

function shipmentInfoLine(label, value) {
  return `
    <div class="sales-sheet-line">
      <div class="sales-sheet-line-label">${label}</div>
      <div class="sales-sheet-line-value">${displayText(value)}</div>
    </div>
  `;
}

function salesDetailBody(order) {
  if (!order) {
    return '<div class="sales-sheet-empty">未找到销售订单详情。</div>';
  }

  const customer = store.customers.find((x) => x.id === order.customerId);
  const linkedPurchaseText = order.linkedPurchaseText ?? order.purchaseNo ?? (order.linkedPurchaseNos || []).join(', ');
  const shipToCompany = order.shipToCompany ?? (customer ? `客户 ${customer.id}` : order.customerId);
  const shipToContact = order.shipToContact ?? (customer?.contactPerson || '');
  const shipToAddress = order.shipToAddress ?? (customer?.address || '');
  const shipToCityZip = order.shipToCityZip ?? (customer?.postalCode ? `${customer.postalCode}` : '');
  const shipToCountry = order.shipToCountry ?? '';
  const shipToTelephone = order.shipToTelephone ?? (customer?.phone || customer?.mobile || '');
  const shipToEmail = order.shipToEmail ?? '';
  const issuedByCompany = order.issuedByCompany ?? 'CRM System Sales';
  const issuedByContact = order.issuedByContact ?? '';
  const issuedByAddress = order.issuedByAddress ?? '';
  const issuedByCityZip = order.issuedByCityZip ?? '';
  const issuedByCountry = order.issuedByCountry ?? 'China';
  const issuedByTelephone = order.issuedByTelephone ?? '';
  const issuedByEmail = order.issuedByEmail ?? '';
  const bankBeneficiary = order.bankBeneficiary ?? '';
  const bankName = order.bankName ?? '';
  const bankAccount = order.bankAccount ?? '';
  const bankLinkedPo = order.bankLinkedPo ?? linkedPurchaseText;
  const bankCustomerId = order.bankCustomerId ?? order.customerId;
  const itemQty = order.itemQty ?? order.salesQty ?? 1;
  const oeNo = order.oeNo ?? order.oemNo ?? '';
  const itemCurrency = order.itemCurrency ?? order.items?.[0]?.currency ?? 'RMB';
  const itemExchangeRate = order.itemExchangeRate ?? order.items?.[0]?.exchangeRate ?? '';
  const exFactoryPrice = order.exFactoryPrice ?? order.salesPrice ?? '';
  const totalAmountRmb = order.totalAmountRmb ?? order.amountRmb ?? '';
  const totalAmountText = formatCurrencyText(totalAmountRmb || (Number(itemQty) * Number(exFactoryPrice) || ''));

  return `
    <div class="sales-sheet">
      <div class="sales-sheet-parties">
        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">SHIP TO</div>
          <div class="sales-sheet-panel-body single-column">
            ${salesSheetField('Company', 'shipToCompany', shipToCompany)}
            ${salesSheetField('Contact', 'shipToContact', shipToContact)}
            ${salesSheetField('Address', 'shipToAddress', shipToAddress)}
            ${salesSheetField('City,ZIP', 'shipToCityZip', shipToCityZip)}
            ${salesSheetField('Country', 'shipToCountry', shipToCountry)}
            ${salesSheetField('Telephone', 'shipToTelephone', shipToTelephone)}
            ${salesSheetField('Email', 'shipToEmail', shipToEmail)}
          </div>
        </section>

        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">ISSUED BY</div>
          <div class="sales-sheet-panel-body single-column">
            ${salesSheetField('Company', 'issuedByCompany', issuedByCompany)}
            ${salesSheetField('Contact', 'issuedByContact', issuedByContact)}
            ${salesSheetField('Address', 'issuedByAddress', issuedByAddress)}
            ${salesSheetField('City,ZIP', 'issuedByCityZip', issuedByCityZip)}
            ${salesSheetField('Country', 'issuedByCountry', issuedByCountry)}
            ${salesSheetField('Telephone', 'issuedByTelephone', issuedByTelephone)}
            ${salesSheetField('Email', 'issuedByEmail', issuedByEmail)}
            ${salesSheetField('NUMBER', 'orderNo', order.orderNo)}
            ${salesSheetField('DATE', 'deliveryDate', order.deliveryDate, { type: 'date' })}
          </div>
        </section>
      </div>

      <div class="sales-sheet-table-block">
        <table class="sales-sheet-table">
          <thead>
            <tr>
              <th>销售订单</th>
              <th>OEM编号</th>
              <th>币种</th>
              <th>汇率</th>
              <th>销售价格</th>
              <th>销售数量</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>${detailInputControl('orderNo', order.orderNo, { className: 'detail-input-inline', readOnly: true })}</td>
              <td>${detailInputControl('oeNo', oeNo, { className: 'detail-input-inline' })}</td>
              <td>${detailInputControl('itemCurrency', itemCurrency, { className: 'detail-input-inline' })}</td>
              <td>${detailInputControl('itemExchangeRate', itemExchangeRate, { type: 'number', className: 'detail-input-inline' })}</td>
              <td>${detailInputControl('exFactoryPrice', exFactoryPrice, { type: 'number', className: 'detail-input-inline' })}</td>
              <td>${detailInputControl('itemQty', itemQty, { type: 'number', className: 'detail-input-inline' })}</td>
            </tr>
            <tr class="sales-sheet-total-row">
              <td colspan="5">In Total</td>
              <td>${displayText(totalAmountText)}</td>
            </tr>
          </tbody>
        </table>
        <div class="sales-sheet-total-note">
          Say total amount in RMB: <strong>${displayText(totalAmountText)}</strong>.
        </div>
      </div>

      <div class="sales-sheet-footer">
        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">BANK INFORMATION</div>
          <div class="sales-sheet-panel-body single-column">
            ${salesSheetField('\u00A0', 'bankBeneficiary', bankBeneficiary)}
            ${salesSheetField('\u00A0', 'bankName', bankName)}
            ${salesSheetField('\u00A0', 'bankAccount', bankAccount)}
            ${salesSheetField('\u00A0', 'bankLinkedPo', bankLinkedPo)}
            ${salesSheetField('\u00A0', 'bankCustomerId', bankCustomerId)}
          </div>
        </section>

        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">OTHER TERMS</div>
          <div class="sales-sheet-panel-body single-column">
            ${salesSheetField('PaymentTerm', 'paymentTerm', order.paymentTerm)}
            ${salesSheetField('PriceTerm', 'priceTerm', order.priceTerm)}
            ${salesSheetField('BankCharge', 'bankCharge', order.bankCharge)}
            ${salesSheetField('LeadTime', 'leadTime', order.leadTime)}
            ${salesSheetField('ShipVia', 'shipVia', order.shipVia)}
            ${salesSheetField('Destination', 'destination', order.destination)}
          </div>
        </section>
      </div>

      <div class="detail-buyer-seller">
        <div class="detail-buyer-seller-item">
          <span>The Buyer</span>
          ${detailInputControl('buyer', order.buyer || '')}
        </div>
        <div class="detail-buyer-seller-item">
          <span>The Seller</span>
          ${detailInputControl('seller', order.seller || '')}
        </div>
      </div>

      ${detailReadOnly ? '' : `
      <div class="detail-actions">
        <button class="btn-primary" type="button" data-sales-detail-save>保存</button>
      </div>
      `}
    </div>
  `;
}

function purchaseContractLine(label, value, options = {}) {
  const content = options.raw ? (value ?? '-') : displayText(value, options.fallback);
  return `
    <div class="purchase-contract-line">
      <div class="purchase-contract-line-label">${label}</div>
      <div class="purchase-contract-line-value">${content}</div>
    </div>
  `;
}

function purchaseContractField(label, field, value, options = {}) {
  return `
    <div class="purchase-contract-line">
      <div class="purchase-contract-line-label">${label}</div>
      <div class="purchase-contract-line-value">${detailInputControl(field, value, options)}</div>
    </div>
  `;
}

function purchaseEditorField(label, fieldConfig, initial = {}) {
  const field = typeof fieldConfig === 'string' ? { name: fieldConfig } : fieldConfig;
  const value = initial?.[field.name] ?? (field.defaultField ? initial?.[field.defaultField] : '') ?? '';
  let input = `<input class="purchase-editor-inline-input" name="${field.name}" type="${field.type || 'text'}" value="${sanitize(value)}" ${field.required ? 'required' : ''}>`;

  if (field.type === 'select') {
    input = renderFormCombo(field.name, value, field.options || [], field.placeholder || '请选择', { searchable: !!field.searchable });
  } else if (field.type === 'textarea') {
    input = `<textarea class="purchase-editor-inline-input" name="${field.name}" rows="${field.rows || 2}" ${field.required ? 'required' : ''}>${sanitize(value)}</textarea>`;
  }

  return `
    <div class="purchase-contract-line">
      <div class="purchase-contract-line-label">${label}</div>
      <div class="purchase-contract-line-value purchase-contract-line-value-edit">${input}</div>
    </div>
  `;
}

const PURCHASE_CONTRACT_FIELDS = [
  ['采购方', 'buyerName'],
  ['合同号', { name: 'poNo', required: true }],
  ['供货方', 'supplier'],
  ['订立日期', { name: 'contractDate', type: 'date' }],
  ['交货日期', { name: 'deliveryDate', type: 'date' }]
];

const PURCHASE_MARK_FIELDS = [
  ['OEM NO', 'markOemNo'],
  ['QTY', { name: 'markQty', type: 'number' }],
  ['N.W.', { name: 'markNetWeight', type: 'number' }],
  ['G.W.', { name: 'markGrossWeight', type: 'number' }],
  ['MEAS', 'markMeas']
];

const PURCHASE_TABLE_COLUMNS = [
  { label: '序号', field: 'itemNo', type: 'number', width: '4%' },
  { label: '客户编号', field: 'customerNo', width: '9%' },
  { label: '产品名称', field: 'productName', width: '10%' },
  { label: '产品图片', field: 'productPic', width: '9%' },
  { label: 'OE编号', field: 'oeNo', fallbackField: 'oemNo', width: '10%' },
  { label: '数量', field: 'qty', type: 'number', fallbackField: 'purchaseQty', width: '7%' },
  { label: '单价-人民币<br>不含税', field: 'unitPrice', type: 'number', width: '10%', rawLabel: true },
  { label: '总金额-人民币<br>不含税', field: 'totalAmount', type: 'number', width: '10%', rawLabel: true },
  { label: '包装要求', field: 'packaging', width: '9%' },
  { label: '备注', field: 'remarks', type: 'textarea', rows: 2, width: '18%' },
  { label: '操作', field: '__actions', width: '4%' }
];

const PURCHASE_PARTY_ROWS = [
  [
    { label: '公司名称：', field: 'partyBuyerCompany', defaultValue: '' },
    { label: '供货方：', field: 'partySellerCompany', defaultValue: '瑞安市力拓汽配' }
  ],
  [
    { label: '地址：', field: 'partyBuyerAddress', defaultValue: '瑞安市星火村老人公寓' },
    { label: '地址：', field: 'partySellerAddress', defaultValue: '' }
  ],
  [
    { label: '电话：', field: 'partyBuyerPhone', defaultValue: '13967717632' },
    { label: '电话：', field: 'partySellerPhone', defaultValue: '' }
  ],
  [
    { label: '经手人：', field: 'partyBuyerAgent', defaultValue: '叶明丽' },
    { label: '经手人：', field: 'partySellerAgent', defaultValue: '' }
  ],
  [
    { label: '采购方盖章：', field: 'partyBuyerStamp', defaultValue: '' },
    { label: '供货方盖章：', field: 'partySellerStamp', defaultValue: '' }
  ]
];

function getPurchaseFieldValue(record, config, fallback = '') {
  const field = typeof config === 'string' ? { name: config } : config;
  const value = record?.[field.name];
  if (value !== undefined && value !== null && value !== '') return value;

  if (field.fallbackField) {
    const fallbackValue = record?.[field.fallbackField];
    if (fallbackValue !== undefined && fallbackValue !== null && fallbackValue !== '') return fallbackValue;
  }

  if (field.defaultValue !== undefined) return field.defaultValue;
  return fallback;
}

function renderPurchaseContractFieldGroup(record, fields, renderer) {
  return fields.map(([label, config]) => renderer(label, config, record)).join('');
}

function renderPurchaseContractTableColgroup() {
  return `
    <colgroup>
      ${PURCHASE_TABLE_COLUMNS.map((column) => `<col style="width: ${column.width};">`).join('')}
    </colgroup>
  `;
}

function renderPurchaseContractTableHead() {
  return `
    <thead>
      <tr>
        ${PURCHASE_TABLE_COLUMNS.map((column) => `<th>${column.rawLabel ? column.label : sanitize(column.label)}</th>`).join('')}
      </tr>
    </thead>
  `;
}

function renderPurchaseContractTableRow(record, renderer) {
  return PURCHASE_TABLE_COLUMNS.filter((column) => column.field !== '__actions').map((column) => renderer(column, record)).join('');
}

function defaultPurchaseOrderItem(item = {}) {
  return {
    itemNo: item.itemNo ?? '',
    customerNo: item.customerNo ?? '',
    productName: item.productName ?? item.itemName ?? '',
    productPic: item.productPic ?? item.itemPic ?? '',
    oeNo: item.oeNo ?? item.oemNo ?? '',
    qty: item.qty ?? item.purchaseQty ?? '',
    unitPrice: item.unitPrice ?? '',
    totalAmount: item.totalAmount ?? '',
    packaging: item.packaging ?? '',
    remarks: item.remarks ?? ''
  };
}

function purchaseOrderItemsFromOrder(order = {}) {
  if (Array.isArray(order.items) && order.items.length) {
    return order.items.map((item) => defaultPurchaseOrderItem(item));
  }
  return [defaultPurchaseOrderItem(order)];
}

function computePurchaseOrderItemAmount(item = {}) {
  const explicit = Number(item.totalAmount);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const qty = Number(item.qty);
  const unitPrice = Number(item.unitPrice);
  if (!Number.isFinite(qty) || !Number.isFinite(unitPrice)) return 0;
  return qty * unitPrice;
}

function renderPurchaseOrderEditorRows(items) {
  return items.map((item, index) => {
    const computedAmount = item.totalAmount ?? computePurchaseOrderItemAmount(item);
    const totalAmount = item.totalAmount === '' ? '' : (computedAmount || '');
    return `
      <tr data-purchase-item-row data-row-index="${index}">
        <td><input class="purchase-editor-table-input" type="number" value="${sanitize(item.itemNo === '' ? index + 1 : item.itemNo)}" data-purchase-item-field="itemNo"></td>
        <td><input class="purchase-editor-table-input" type="text" value="${sanitize(item.customerNo ?? '')}" data-purchase-item-field="customerNo"></td>
        <td><input class="purchase-editor-table-input" type="text" value="${sanitize(item.productName ?? '')}" data-purchase-item-field="productName"></td>
        <td><input class="purchase-editor-table-input" type="text" value="${sanitize(item.productPic ?? '')}" data-purchase-item-field="productPic"></td>
        <td><input class="purchase-editor-table-input" type="text" value="${sanitize(item.oeNo ?? '')}" data-purchase-item-field="oeNo"></td>
        <td><input class="purchase-editor-table-input" type="number" value="${sanitize(item.qty ?? '')}" data-purchase-item-field="qty"></td>
        <td><input class="purchase-editor-table-input" type="number" value="${sanitize(item.unitPrice ?? '')}" data-purchase-item-field="unitPrice"></td>
        <td><input class="purchase-editor-table-input" type="number" value="${sanitize(totalAmount)}" data-purchase-item-field="totalAmount"></td>
        <td><input class="purchase-editor-table-input" type="text" value="${sanitize(item.packaging ?? '')}" data-purchase-item-field="packaging"></td>
        <td><textarea class="purchase-editor-table-input purchase-editor-table-textarea" rows="2" data-purchase-item-field="remarks">${sanitize(item.remarks ?? '')}</textarea></td>
        <td class="purchase-item-actions-cell">
          <div class="purchase-item-row-actions">
            <button class="row-action-btn row-action-btn-edit" type="button" data-purchase-item-add title="新增行" aria-label="新增明细行">
              <i class="ph ph-plus" aria-hidden="true"></i>
            </button>
            <button class="row-action-btn row-action-btn-delete" type="button" data-purchase-item-remove title="删除行" aria-label="删除明细行">
              <i class="ph ph-trash" aria-hidden="true"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function collectPurchaseOrderItems(root) {
  const rows = Array.from(root.querySelectorAll('[data-purchase-item-row]'));
  return rows.map((row) => {
    const read = (field) => row.querySelector(`[data-purchase-item-field="${field}"]`)?.value ?? '';
    const toNumberOrNull = (value) => {
      if (value === '' || value === null || value === undefined) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };

    const qty = toNumberOrNull(read('qty'));
    const unitPrice = toNumberOrNull(read('unitPrice'));
    const totalAmount = toNumberOrNull(read('totalAmount')) ?? computePurchaseOrderItemAmount({ qty, unitPrice });

    return {
      itemNo: toNumberOrNull(read('itemNo')),
      customerNo: String(read('customerNo') || '').trim(),
      productName: String(read('productName') || '').trim(),
      productPic: String(read('productPic') || '').trim(),
      oeNo: String(read('oeNo') || '').trim(),
      qty,
      unitPrice,
      totalAmount,
      packaging: String(read('packaging') || '').trim(),
      remarks: String(read('remarks') || '').trim()
    };
  }).filter((item) => (
    item.customerNo
    || item.productName
    || item.productPic
    || item.oeNo
    || item.qty !== null
    || item.unitPrice !== null
    || item.totalAmount
    || item.packaging
    || item.remarks
  ));
}

function bindPurchaseOrderItemEditor(form) {
  if (!form || form.dataset.purchaseItemsBound === 'true') return;
  const body = form.querySelector('[data-purchase-items-body]');
  const totalQtyCell = form.querySelector('[data-purchase-items-total-qty]');
  const totalAmountCell = form.querySelector('[data-purchase-items-total-amount]');
  if (!body || !totalQtyCell || !totalAmountCell) return;

  form.dataset.purchaseItemsBound = 'true';

  const readRows = () => {
    const items = collectPurchaseOrderItems(form);
    return items.length ? items : [defaultPurchaseOrderItem()];
  };

  const updateTotals = () => {
    const items = readRows();
    const totalQty = items.reduce((sum, item) => sum + Number(item.qty || 0), 0);
    const totalAmount = items.reduce((sum, item) => sum + Number(item.totalAmount || computePurchaseOrderItemAmount(item) || 0), 0);
    totalQtyCell.textContent = displayText(formatNumberText(totalQty || 0));
    totalAmountCell.textContent = displayText(formatCurrencyText(totalAmount || 0));
  };

  const renderRows = (items) => {
    body.innerHTML = renderPurchaseOrderEditorRows(items);
    updateTotals();
  };

  form.addEventListener('click', (event) => {
    const addButton = event.target.closest('[data-purchase-item-add]');
    if (addButton) {
      const items = readRows();
      items.push(defaultPurchaseOrderItem({ itemNo: items.length + 1 }));
      renderRows(items);
      return;
    }

    const removeButton = event.target.closest('[data-purchase-item-remove]');
    if (removeButton) {
      const row = removeButton.closest('[data-purchase-item-row]');
      const index = Number(row?.dataset.rowIndex ?? -1);
      const items = readRows().filter((_, itemIndex) => itemIndex !== index);
      renderRows(items.length ? items : [defaultPurchaseOrderItem()]);
    }
  });

  form.addEventListener('input', (event) => {
    if (event.target.closest('[data-purchase-item-row]')) {
      updateTotals();
    }
  });
}

function renderPurchasePartyTable(record, cellRenderer) {
  return `
    <div class="purchase-party-table">
      ${PURCHASE_PARTY_ROWS.map((row) => `
        <div class="purchase-party-row">
          ${row.map((cell) => cellRenderer(cell, record)).join('')}
        </div>
      `).join('')}
    </div>
  `;
}

function renderPurchasePartyDetailCell(cell, order) {
  return `
    <div class="purchase-party-cell">
      <span class="purchase-party-label">${cell.label}</span>
      ${detailInputControl(cell.field, getPurchaseFieldValue(order, { name: cell.field, defaultValue: cell.defaultValue }), { className: 'detail-input-inline' })}
    </div>
  `;
}

function renderPurchasePartyEditorCell(cell, initial) {
  return `
    <div class="purchase-party-cell">
      <span class="purchase-party-label">${cell.label}</span>
      <input class="purchase-editor-inline-input" name="${cell.field}" type="text" value="${sanitize(getPurchaseFieldValue(initial, { name: cell.field, defaultValue: cell.defaultValue }))}">
    </div>
  `;
}

function purchaseDetailBody(order) {
  if (!order) {
    return '<div class="sales-sheet-empty">未找到采购订单详情。</div>';
  }

  const linkedSalesNo = order.linkedSalesNo ?? '';
  const qty = getPurchaseFieldValue(order, { name: 'qty', fallbackField: 'purchaseQty' });
  const unitPrice = getPurchaseFieldValue(order, 'unitPrice');
  const totalAmount = getPurchaseFieldValue(order, 'totalAmount');
  const shippingMark = getPurchaseFieldValue(order, 'shippingMark');
  const stateText = displayText(plainStatus(order.state ?? ''));
  const markValues = {
    markOemNo: getPurchaseFieldValue(order, 'markOemNo'),
    markQty: getPurchaseFieldValue(order, { name: 'markQty', defaultValue: qty }),
    markNetWeight: getPurchaseFieldValue(order, 'markNetWeight'),
    markGrossWeight: getPurchaseFieldValue(order, 'markGrossWeight'),
    markMeas: getPurchaseFieldValue(order, 'markMeas')
  };
  const totalAmountText = formatCurrencyText(totalAmount || (Number(qty) * Number(unitPrice) || ''));

  return `
    <div class="purchase-contract">
      <div class="purchase-contract-info-grid">
        <section class="purchase-contract-panel">
          <div class="purchase-contract-panel-title">合同信息</div>
          <div class="purchase-contract-panel-body">
            ${renderPurchaseContractFieldGroup(order, PURCHASE_CONTRACT_FIELDS, (label, config, record) => {
              const field = typeof config === 'string' ? { name: config } : config;
              const detailField = field.detailName || field.name;
              return purchaseContractField(label, detailField, getPurchaseFieldValue(record, { ...field, name: detailField }), field.type ? { type: field.type } : {});
            })}
          </div>
        </section>

      </div>

      <div class="purchase-contract-table-block">
        <table class="purchase-contract-table">
          ${renderPurchaseContractTableColgroup()}
          ${renderPurchaseContractTableHead()}
          <tbody>
            <tr>
              ${renderPurchaseContractTableRow(order, (column, record) => {
                const value = getPurchaseFieldValue(record, column, column.field === 'itemNo' ? 1 : '');
                const controlOptions = { className: 'detail-input-inline' };
                if (column.type) controlOptions.type = column.type;
                if (column.rows) controlOptions.rows = column.rows;
                return `<td>${detailInputControl(column.field, value, controlOptions)}</td>`;
              })}
            </tr>
            <tr class="purchase-contract-total-row">
              <td colspan="5">总计</td>
              <td>${displayText(formatNumberText(qty))}</td>
              <td></td>
              <td>${displayText(totalAmountText)}</td>
              <td colspan="3"></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="purchase-contract-footer">
        <section class="purchase-contract-mark-panel">
          <div class="purchase-contract-panel-title">运输标记</div>
          <div class="purchase-contract-mark-body">
            <div class="purchase-contract-mark-preview">
              <div class="purchase-contract-mark-label">正唛</div>
              <div class="purchase-contract-mark-value">${detailInputControl('shippingMark', shippingMark)}</div>
            </div>
            <div class="purchase-contract-mark-meta">
              ${renderPurchaseContractFieldGroup(markValues, PURCHASE_MARK_FIELDS, (label, config, record) => {
                const field = typeof config === 'string' ? { name: config } : config;
                return purchaseContractField(label, field.name, getPurchaseFieldValue(record, field), field.type ? { type: field.type } : {});
              })}
            </div>
          </div>
        </section>
      </div>

      ${renderPurchasePartyTable(order, renderPurchasePartyDetailCell)}

      ${detailReadOnly ? '' : `
      <div class="detail-actions">
        <button class="btn-primary" type="button" data-purchase-detail-save>保存</button>
      </div>
      `}
    </div>
  `;
}

function isWithinDays(dateStr, days) {
  const diff = daysUntil(dateStr);
  return !Number.isNaN(diff) && diff <= 0 && diff >= -days;
}

function download(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function buildFinanceExportParams() {
  const params = new URLSearchParams();
  if (financeFilters.type) params.set('type', financeFilters.type);
  if (financeFilters.method) params.set('method', financeFilters.method);
  const keyword = String(financeFilters.keyword || '').trim();
  if (keyword) params.set('q', keyword);
  return params;
}

const exportParamBuilders = {
  suppliers: () => buildSupplierListParams({ filters: supplierFilters, page: 1, pageSize: EXPORT_PAGE_SIZE }),
  customers: () => new URLSearchParams(),
  products: () => buildProductListParams({ filters: productFilters, page: 1, pageSize: EXPORT_PAGE_SIZE }),
  salesOrders: () => buildSalesListParams({ filters: salesFilters, page: 1, pageSize: EXPORT_PAGE_SIZE }),
  purchaseOrders: () => buildPurchaseListParams({ filters: purchaseFilters, page: 1, pageSize: EXPORT_PAGE_SIZE }),
  shipments: () => buildShipmentListParams({ page: 1, pageSize: EXPORT_PAGE_SIZE }),
  financeEntries: buildFinanceExportParams
};

function buildCurrentExportParams() {
  return (exportParamBuilders[currentModule] || (() => new URLSearchParams()))();
}

async function exportCurrent() {
  if (currentModule === 'dashboard') return;
  const resource = RESOURCE_ENDPOINTS[currentModule];
  if (!resource) return;
  const params = buildCurrentExportParams();
  params.set('format', 'csv');

  try {
    const response = await fetch(apiUrl(`/${resource}/export?${params.toString()}`), {
      credentials: 'include'
    });
    if (!response.ok) {
      const message = await response.text().catch(() => '');
      throw new Error(message || `导出失败：${response.status}`);
    }
    const blob = await response.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${resource}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (error) {
    console.warn('Export failed', error);
    window.alert(error instanceof Error ? error.message : '导出失败，请稍后重试。');
  }
}

function openDeleteConfirm(moduleKey, idField, idValue) {
  pendingDelete = { moduleKey, idField, idValue };
  renderModule();
}

function closeDeleteConfirm() {
  pendingDelete = null;
  renderModule();
}

async function confirmDelete() {
  if (!pendingDelete) return;
  await deleteRecord(pendingDelete.moduleKey, pendingDelete.idValue);
  if (editingId === pendingDelete.idValue) editingId = null;
  pendingDelete = null;
  renderModule();
}

function makeForm(fields, initial, options = {}) {
  const title = options.hasOwnProperty('title') ? options.title : (editingId ? '编辑记录' : '新建记录');
  const resetLabel = options.resetLabel ?? '取消';
  const cardClass = options.cardClass || 'form-card';

  return `
    <div class="${cardClass}">
      ${title ? `<div class="card-header" style="margin-bottom:12px;">
        <div class="card-title" style="font-size:14px;">${title}</div>
      </div>` : ''}
      <form id="module-form" class="form-grid">
        ${fields.map((f) => {
          const value = initial?.[f.name] ?? '';
          const labelClass = ['form-field', f.full ? 'form-span' : '', f.className].filter(Boolean).join(' ');
          let input = `<input name="${f.name}" type="${f.type || 'text'}" value="${sanitize(value)}" ${f.required ? 'required' : ''}>`;
          if (f.type === 'select') {
            input = renderFormCombo(f.name, value, f.options || [], f.placeholder || '请选择', { searchable: !!f.searchable });
          }
          if (f.type === 'select-custom') {
            const useCustomInput = value && !f.options.includes(value);
            input = `
              ${renderFormCombo(
                f.name,
                useCustomInput ? '__custom__' : value,
                [...f.options, { value: '__custom__', label: '自定义' }],
                f.placeholder || '请选择',
                { searchable: !!f.searchable }
              )}
              <div data-custom-input="${f.name}" style="margin-top:8px;${useCustomInput ? '' : 'display:none;'}">
                <input
                  name="${f.name}Custom"
                  type="text"
                  value="${useCustomInput ? sanitize(value) : ''}"
                  placeholder="${sanitize(f.customPlaceholder || `请输入${f.label}`)}"
                  autocomplete="off"
                  ${f.required && useCustomInput ? 'required' : ''}
                >
              </div>
            `;
          }
          if (f.type === 'textarea') {
            input = `<textarea name="${f.name}" ${f.required ? 'required' : ''}>${sanitize(value)}</textarea>`;
          }
          if (f.type === 'image-upload') {
            input = `
              <input name="${f.name}" type="hidden" value="${sanitize(value)}">
              <div class="image-upload-field" onclick="this.querySelector('input[type=file]').click()">
                ${value ? `<img class="image-upload-preview" src="${sanitize(productImage({ productImage: value }))}" alt="${sanitize(f.label)}">` : `<div class="image-upload-placeholder"><i class="ph ph-upload-simple" style="font-size: 24px; margin-bottom: 8px;"></i><div>点击上传图片</div></div>`}
                <input name="${f.name}File" type="file" accept="image/*" style="display: none;">
              </div>
            `;
          }
          return `<label class="${labelClass}"><span class="form-label">${f.label}</span>${input}</label>`;
        }).join('')}
        <div class="stack form-actions" style="margin-top:6px;">
          <button class="btn-primary" type="submit">保存</button>
          ${resetLabel ? `<button class="btn-secondary" type="button" id="form-reset">${resetLabel}</button>` : ''}
        </div>
      </form>
    </div>
  `;
}

function makeFieldGroup(fields, initial) {
  return fields.map((f) => {
    const value = initial?.[f.name] ?? '';
    const labelClass = ['form-field', f.full ? 'form-span' : '', f.className].filter(Boolean).join(' ');
    let input = `<input name="${f.name}" type="${f.type || 'text'}" value="${sanitize(value)}" ${f.required ? 'required' : ''}>`;
    if (f.type === 'select') {
      input = renderFormCombo(f.name, value, f.options || [], f.placeholder || '请选择', { searchable: !!f.searchable });
    }
    if (f.type === 'textarea') {
      input = `<textarea name="${f.name}" ${f.required ? 'required' : ''}>${sanitize(value)}</textarea>`;
    }
    if (f.type === 'number') {
      input = `<input name="${f.name}" type="number" value="${sanitize(value)}" ${f.required ? 'required' : ''}>`;
    }
    if (f.type === 'date') {
      input = `<input name="${f.name}" type="date" value="${sanitize(value)}" ${f.required ? 'required' : ''}>`;
    }
    return `<label class="${labelClass}"><span class="form-label">${f.label}</span>${input}</label>`;
  }).join('');
}

function makeProductForm(initial) {
  const imageSrc = initial?.productImage ? sanitize(productImage({ productImage: initial.productImage })) : '';
  const { supplierNoOptions, supplierNameOptions } = buildSupplierSelectOptions(store.suppliers);

  return `
    <div class="modal-form product-modal-form">
      <form id="module-form" class="product-form-layout">
        <section class="product-form-media-card">
          <div class="product-form-media-head">
            <div class="product-form-media-title">产品图片</div>
          </div>
          <input name="productImage" type="hidden" value="${sanitize(initial?.productImage || '')}">
          <div class="product-form-media-stage" data-product-image-picker>
            ${imageSrc
              ? `<img class="product-form-media-preview" src="${imageSrc}" alt="产品图片预览">`
              : `<div class="product-form-media-placeholder"><i class="ph ph-image-square"></i><span>点击上传图片</span></div>`}
            <button class="product-form-media-remove ${imageSrc ? '' : 'is-hidden'}" type="button" data-product-image-clear aria-label="清除图片">
              <i class="ph ph-x"></i>
            </button>
            <input name="productImageFile" type="file" accept="image/*" class="product-form-media-input">
          </div>
        </section>

        <section class="product-form-panel product-form-panel-compact">
          <div class="product-form-panel-grid">
            ${makeFieldGroup([
              { name: 'companyNo', label: '公司编号', required: true },
              { name: 'oemNo', label: 'OEM编号', required: true },
              { name: 'productCategory', label: '产品类目' },
              { name: 'productClassification', label: '产品归类' },
              { name: 'supplier', label: '供应商', type: 'select', options: supplierNameOptions, placeholder: '搜索供应商名称', searchable: true },
              { name: 'supplierNo', label: '供应商编号', type: 'select', options: supplierNoOptions, placeholder: '搜索供应商编号', searchable: true },
              { name: 'supplierPrice', label: '供应商价格', type: 'number' },
              { name: 'salesPrice', label: '销售价格', type: 'number' },
              { name: 'grossWeight', label: '毛重', type: 'number' },
              { name: 'netWeight', label: '净重', type: 'number' },
              { name: 'stockQty', label: '库存数量', type: 'number' },
              { name: 'stockThreshold', label: '库存预警值', type: 'number' }
            ], initial)}
          </div>
        </section>

        <section class="product-form-panel product-form-panel-wide">
          <div class="product-form-panel-grid">
            ${makeFieldGroup([
              { name: 'productName', label: '品名', required: true, full: true },
              { name: 'productSpec', label: '产品规格' },
              { name: 'boxSpec', label: '箱规' },
              { name: 'vehicleModel', label: '车型', required: true, full: true },
              { name: 'remarks', label: '备注', type: 'textarea', full: true }
            ], initial)}
          </div>
        </section>

        <div class="stack form-actions product-form-actions">
          <button class="btn-primary" type="submit">保存</button>
          <button class="btn-secondary" type="button" id="form-reset">取消</button>
        </div>
      </form>
    </div>
  `;
}

function bindCustomSelects(form) {
  form.querySelectorAll('[data-form-combo]').forEach((combo) => {
    if (combo.dataset.bound === 'true') return;
    combo.dataset.bound = 'true';

    const fieldName = combo.dataset.formCombo;
    const searchable = combo.dataset.searchable === 'true';
    const displayInput = combo.querySelector('[data-form-combo-display]');
    const hiddenInput = combo.querySelector(`input[type="hidden"][name="${fieldName}"]`);
    const toggle = combo.querySelector('.combo-box-toggle');
    const options = [...combo.querySelectorAll('[data-form-combo-option]')];
    const customWrap = form.querySelector(`[data-custom-input="${fieldName}"]`);
    const customInput = customWrap?.querySelector(`input[name="${fieldName}Custom"]`);
    const placeholder = displayInput?.dataset.placeholder || '请选择';

    const syncCustomState = () => {
      const isCustom = hiddenInput?.value === '__custom__';
      if (customWrap) customWrap.style.display = isCustom ? 'block' : 'none';
      if (customInput) {
        customInput.required = isCustom;
        if (!isCustom) customInput.value = '';
      }
    };

    const applyEmptyState = () => {
      const hasVisibleOption = options.some((option) => !option.classList.contains('is-hidden'));
      combo.querySelector('.combo-box-menu')?.classList.toggle('is-empty', !hasVisibleOption);
    };

    const filterOptions = (keyword = '') => {
      const normalizedKeyword = String(keyword || '').trim().toLowerCase();
      options.forEach((option) => {
        const haystack = `${option.dataset.value || ''} ${option.dataset.label || option.textContent || ''}`.toLowerCase();
        option.classList.toggle('is-hidden', !!normalizedKeyword && !haystack.includes(normalizedKeyword));
      });
      applyEmptyState();
    };

    const setSelectedOption = (value, label) => {
      hiddenInput.value = value || '';
      combo.dataset.selectedValue = value || '';
      combo.dataset.selectedLabel = label || '';
      if (displayInput) {
        displayInput.value = label || value || '';
        displayInput.placeholder = placeholder;
      }
      syncCustomState();
      hiddenInput?.dispatchEvent(new Event('change', { bubbles: true }));
    };

    const restoreDisplay = () => {
      if (!displayInput) return;
      const selectedLabel = combo.dataset.selectedLabel || '';
      displayInput.value = selectedLabel || '';
      displayInput.placeholder = placeholder;
    };

    const close = () => {
      combo.classList.remove('open');
      if (searchable) {
        const typedValue = String(displayInput?.value || '').trim().toLowerCase();
        if (typedValue && !hiddenInput.value) {
          const exactMatch = options.find((option) => {
            const optionValue = String(option.dataset.value || '').trim().toLowerCase();
            const optionLabel = String(option.dataset.label || option.textContent || '').trim().toLowerCase();
            return optionValue === typedValue || optionLabel === typedValue;
          });
          if (exactMatch) {
            setSelectedOption(
              exactMatch.dataset.value || '',
              exactMatch.dataset.label || exactMatch.textContent || ''
            );
          }
        }
        restoreDisplay();
        filterOptions('');
      }
    };

    const open = () => {
      form.querySelectorAll('.form-combo.open').forEach((node) => {
        if (node !== combo) node.classList.remove('open');
      });
      combo.classList.add('open');
      if (searchable) {
        filterOptions('');
      }
    };

    if (searchable) {
      displayInput?.addEventListener('focus', () => {
        displayInput.select?.();
        filterOptions('');
        open();
      });
      displayInput?.addEventListener('input', () => {
        hiddenInput.value = '';
        filterOptions(displayInput.value);
        open();
      });
    } else {
      displayInput?.addEventListener('click', (event) => {
        event.preventDefault();
        combo.classList.contains('open') ? close() : open();
      });
    }

    toggle?.addEventListener('click', (event) => {
      event.preventDefault();
      if (combo.classList.contains('open')) {
        close();
      } else {
        open();
        if (searchable) displayInput?.focus();
      }
    });

    options.forEach((option) => {
      option.addEventListener('click', () => {
        setSelectedOption(
          option.dataset.value || '',
          option.dataset.label || option.textContent || ''
        );
        close();
      });
    });

    document.addEventListener('click', (event) => {
      if (!combo.contains(event.target)) close();
    });

    combo.dataset.selectedValue = hiddenInput?.value || '';
    combo.dataset.selectedLabel = displayInput?.value || '';
    syncCustomState();
    filterOptions('');
  });
}

function setFormComboValue(form, fieldName, value) {
  const combo = form.querySelector(`[data-form-combo="${fieldName}"]`);
  const hiddenInput = combo?.querySelector(`input[type="hidden"][name="${fieldName}"]`);
  const displayInput = combo?.querySelector('[data-form-combo-display]');
  if (!hiddenInput || !displayInput) return;

  const normalized = String(value || '').trim();
  const matched = [...combo.querySelectorAll('[data-form-combo-option]')]
    .find((option) => (option.dataset.value || '') === normalized);

  hiddenInput.value = normalized;
  const label = matched?.dataset.label || matched?.textContent || normalized || '';
  combo.dataset.selectedValue = normalized;
  combo.dataset.selectedLabel = label;
  displayInput.value = label;
}

function setFormInputValue(form, fieldName, value) {
  const input = form.querySelector(`[name="${fieldName}"]`);
  if (!input) return;
  input.value = String(value || '').trim();
}

function bindProductSupplierLinkage(form) {
  if (!form || form.dataset.productSupplierBound === 'true') return;

  const supplierNoInput = form.querySelector('input[type="hidden"][name="supplierNo"]');
  const supplierInput = form.querySelector('input[type="hidden"][name="supplier"]');
  if (!supplierNoInput || !supplierInput) return;

  form.dataset.productSupplierBound = 'true';

  const applySync = (changedField) => {
    const next = syncProductSupplierFields({
      supplierNo: supplierNoInput.value,
      supplier: supplierInput.value
    }, store.suppliers, changedField);

    setFormComboValue(form, 'supplierNo', next.supplierNo);
    setFormComboValue(form, 'supplier', next.supplier);
  };

  supplierNoInput.addEventListener('change', () => applySync('supplierNo'));
  supplierInput.addEventListener('change', () => applySync('supplier'));

  if (supplierNoInput.value) {
    applySync('supplierNo');
  } else if (supplierInput.value) {
    applySync('supplier');
  }
}

function bindSalesCustomerLinkage(form) {
  if (!form || form.dataset.salesCustomerBound === 'true') return;

  const customerInput = form.querySelector('input[type="hidden"][name="customerId"]');
  if (!customerInput) return;

  form.dataset.salesCustomerBound = 'true';

  const applySync = (overwrite) => {
    const next = syncSalesCustomerFields({
      customerId: customerInput.value,
      shipToCompany: form.querySelector('[name="shipToCompany"]')?.value,
      shipToContact: form.querySelector('[name="shipToContact"]')?.value,
      shipToAddress: form.querySelector('[name="shipToAddress"]')?.value,
      shipToCityZip: form.querySelector('[name="shipToCityZip"]')?.value,
      shipToTelephone: form.querySelector('[name="shipToTelephone"]')?.value
    }, store.customers, { overwrite });

    setFormComboValue(form, 'customerId', next.customerId);
    setFormInputValue(form, 'shipToCompany', next.shipToCompany);
    setFormInputValue(form, 'shipToContact', next.shipToContact);
    setFormInputValue(form, 'shipToAddress', next.shipToAddress);
    setFormInputValue(form, 'shipToCityZip', next.shipToCityZip);
    setFormInputValue(form, 'shipToTelephone', next.shipToTelephone);
  };

  customerInput.addEventListener('change', () => applySync(true));

  if (customerInput.value) {
    applySync(false);
  }
}

function renderNav() {
  navItems.forEach((item) => {
    const active = item.dataset.module === currentModule;
    item.classList.toggle('active-light', active);
  });
}

function setKpis(cards) {
  const icons = ['ph-shopping-bag-open', 'ph-users-three', 'ph-shopping-cart-simple', 'ph-envelope-simple'];
  kpiGridEl.className = "kpi-grid analytics-grid-row-1";
  kpiGridEl.innerHTML = cards.map((card, index) => `
    <div class="stat-card ${card.tone || ''} stat-tone-${(index % 4) + 1}">
      <div class="stat-top">
        <div class="stat-icon-wrapper">
          <i class="ph ${icons[index % icons.length]}"></i>
        </div>
        <div class="stat-trend ${index === 1 ? 'trend-down' : 'trend-up'}">
          <i class="ph ${index === 1 ? 'ph-trend-down' : 'ph-trend-up'}"></i>
          ${index === 1 ? '-0.1%' : `+${(2.4 + index * 0.4).toFixed(1)}%`}
        </div>
      </div>
      <div class="stat-main">
        <div class="stat-content">
          <h3 class="stat-title">${card.label}</h3>
          <div class="stat-value">${card.value}</div>
        </div>
      </div>
    </div>
  `).join('');
}

function renderKpis() {
  if (currentModule === 'dashboard') {
    setKpis((dashboardState.summary?.kpis || []).map((card) => ({
      ...card,
      value: card.label === '资金净额' ? toCurrency(card.value) : card.value
    })));
    return;
  }

  if (currentModule === 'customers') {
    const sampleSendingCustomers = store.customers.filter((x) => x.followStatus === 'sampleSending').length;
    const negotiatingCustomers = store.customers.filter((x) => x.followStatus === 'negotiating').length;
    const wonCustomers = store.customers.filter((x) => x.followStatus === 'wonCustomer').length;

    setKpis([
      { label: '客户总数', value: store.customers.length, hint: '全部客户档案', tone: 'light-blue' },
      { label: '寄样中', value: sampleSendingCustomers, hint: '当前寄样跟进中', tone: 'light-teal' },
      { label: '谈判中', value: negotiatingCustomers, hint: '当前商务推进中', tone: 'light-purple' },
      { label: '成交客户', value: wonCustomers, hint: '已完成成交转化', tone: 'light-grey' }
    ]);
    return;
  }

  if (currentModule === 'suppliers') {
    const withContact = store.suppliers.filter((x) => x.contactPerson || x.phone || x.mobile).length;
    const withWebsite = store.suppliers.filter((x) => x.website).length;
    const updatedThisWeek = store.suppliers.filter((x) => isWithinDays(x.updatedAt, 7)).length;

    setKpis([
      { label: '供应商总数', value: store.suppliers.length, hint: '全部供应商档案', tone: 'light-blue' },
      { label: '可联系供应商', value: withContact, hint: '已录入联系人或电话', tone: 'light-teal' },
      { label: '官网资料', value: withWebsite, hint: '已录入网站信息', tone: 'light-purple' },
      { label: '近 7 日更新', value: updatedThisWeek, hint: '最近维护记录', tone: 'light-grey' }
    ]);
    return;
  }

  if (currentModule === 'products') {
    const sourceRows = productListState.rows.length ? productListState.rows : store.products;
    const lowStock = sourceRows.filter((p) => p.stockQty < p.stockThreshold).length;
    const categoryCount = new Set((productListState.options.productCategory || []).map((value) => String(value || '').trim()).filter(Boolean)).size;
    const totalStock = sourceRows.reduce((sum, p) => sum + Number(p.stockQty || 0), 0);
    const updatedThisWeek = sourceRows.filter((p) => isWithinDays(p.updatedAt, 7)).length;

    setKpis([
      { label: 'OEM 数量', value: productListState.total || sourceRows.length, hint: '产品清单总条目', tone: 'light-blue' },
      { label: '类目数量', value: categoryCount, hint: '当前产品类目数', tone: 'light-teal' },
      { label: '库存预警', value: lowStock, hint: '按当前页已加载数据统计', tone: 'light-purple' },
      { label: '现有库存', value: totalStock, hint: `当前页近 7 日更新 ${updatedThisWeek}`, tone: 'light-grey' }
    ]);
    return;
  }

  if (currentModule === 'salesOrders') {
    setKpis([]);
    return;
  }

  if (currentModule === 'purchaseOrders') {
    const rows = purchaseListState.rows || [];
    const totalRows = Number(purchaseListState.total || rows.length);
    const linkedOrders = rows.filter((x) => x.linkedSalesNo).length;
    const draftOrders = rows.filter((x) => x.state === 'draft').length;
    const urgentOrders = rows.filter((x) => daysUntil(x.deliveryDate) <= 3).length;
    const totalAmount = rows.reduce((sum, x) => sum + Number(x.totalAmount || 0), 0);

    setKpis([
      { label: '采购单量', value: totalRows, hint: '后端分页总数', tone: 'light-blue' },
      { label: '关联销售', value: linkedOrders, hint: '按当前页已加载数据', tone: 'light-teal' },
      { label: '待推进', value: draftOrders, hint: `当前页临近交付 ${urgentOrders} 单`, tone: 'light-purple' },
      { label: '采购总额', value: toCurrency(totalAmount), hint: '当前页合同金额', tone: 'light-grey' }
    ]);
    return;
  }

  if (currentModule === 'shipments') {
    const rows = shipmentListState.rows || [];
    const totalRows = Number(shipmentListState.total || rows.length);
    const overdueShipments = rows.filter((x) => daysUntil(x.deliveryDate) < 0).length;
    const upcomingShipments = rows.filter((x) => daysUntil(x.deliveryDate) <= 3).length;
    const totalQty = rows.reduce((sum, x) => sum + Number(x.qty || 0), 0);
    const totalVolume = rows.reduce((sum, x) => sum + Number(x.cbm || 0), 0);

    setKpis([
      { label: '发货批次', value: totalRows, hint: '后端分页总数', tone: 'light-blue' },
      { label: '近期待收', value: upcomingShipments, hint: '按当前页 3 天内交付', tone: 'light-teal' },
      { label: '逾期发货', value: overdueShipments, hint: '按当前页统计', tone: 'light-purple' },
      { label: '发货体量', value: `${totalQty} / ${totalVolume.toFixed(1)} CBM`, hint: '当前页数量 / 体积', tone: 'light-grey' }
    ]);
    return;
  }

  const income = store.financeEntries.filter((x) => isIncomeType(x.type)).reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const expense = store.financeEntries.filter((x) => isExpenseType(x.type)).reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const recentEntries = store.financeEntries.filter((x) => isWithinDays(x.date, 7)).length;
  const linkedEntries = store.financeEntries.filter((x) => x.linkedSalesNo || x.linkedPurchaseNo).length;

  setKpis([
    { label: '收入', value: toCurrency(income), hint: '已记录回款', tone: 'light-blue' },
    { label: '支出', value: toCurrency(expense), hint: '已记录付款', tone: 'light-teal' },
    { label: '净额', value: toCurrency(income - expense), hint: '当前后端结余', tone: 'light-purple' },
    { label: '关联流水', value: linkedEntries, hint: `近 7 日新增 ${recentEntries}`, tone: 'light-grey' }
  ]);
}

function wireRowActions(moduleKey, idField) {
  contentEl.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      editingId = btn.dataset.edit;
      dialogModule = moduleKey;
      renderModule();
    });
  });

  contentEl.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openDeleteConfirm(moduleKey, idField, btn.dataset.del);
    });
  });
}

function bindForm(moduleKey, idField, numeric = [], onSubmitDone = null, onReset = null) {
  const form = contentEl.querySelector('#module-form');
  if (!form) return;

  bindCustomSelects(form);
  if (moduleKey === 'products') {
    bindProductSupplierLinkage(form);
  }
  if (moduleKey === 'salesOrders') {
    bindSalesCustomerLinkage(form);
    bindSalesOrderItemEditor(form);
  }
  if (moduleKey === 'purchaseOrders') {
    bindPurchaseOrderItemEditor(form);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());

    form.querySelectorAll('[data-form-combo]').forEach((combo) => {
      const fieldName = combo.dataset.formCombo;
      const hiddenInput = combo.querySelector(`input[type="hidden"][name="${fieldName}"]`);
      const customFieldName = `${fieldName}Custom`;
      if (hiddenInput?.value === '__custom__') {
        data[fieldName] = String(data[customFieldName] || '').trim();
      }
      delete data[customFieldName];
    });

    numeric.forEach((k) => {
      data[k] = data[k] === '' ? '' : Number(data[k]);
    });

    if (moduleKey === 'purchaseOrders') {
      const items = collectPurchaseOrderItems(form);
      const firstItem = items[0] || defaultPurchaseOrderItem();
      const totalQty = items.reduce((sum, item) => sum + Number(item.qty || 0), 0);
      const totalAmount = items.reduce((sum, item) => sum + Number(item.totalAmount || computePurchaseOrderItemAmount(item) || 0), 0);

      data.items = items;
      data.contractNo = data.contractNo || data.poNo || '';
      data.itemNo = firstItem.itemNo ?? '';
      data.customerNo = firstItem.customerNo || '';
      data.productName = firstItem.productName || '';
      data.productPic = firstItem.productPic || '';
      data.oeNo = firstItem.oeNo || '';
      data.qty = totalQty || '';
      data.purchaseQty = totalQty || '';
      data.unitPrice = firstItem.unitPrice ?? '';
      data.totalAmount = totalAmount || '';
      data.packaging = firstItem.packaging || data.packaging || '';
      data.remarks = firstItem.remarks || data.remarks || '';
      data.oemNo = firstItem.oeNo || data.oemNo || '';
    }

    if (moduleKey === 'salesOrders') {
      const items = collectSalesOrderItems(form);
      const firstItem = items[0] || defaultSalesOrderItem();
      const totalQty = items.reduce((sum, item) => sum + Number(item.qty || 0), 0);
      const totalAmount = items.reduce((sum, item) => sum + Number(item.totalAmountRmb || computeSalesOrderItemAmount(item) || 0), 0);

      data.items = items;
      data.oeNo = firstItem.oeNo || '';
      data.itemNo = firstItem.itemNo ?? '';
      data.facNo = firstItem.facNo || '';
      data.itemName = firstItem.itemName || '';
      data.itemPic = firstItem.itemPic || '';
      data.itemQty = firstItem.qty ?? '';
      data.itemCurrency = firstItem.currency || 'RMB';
      data.itemExchangeRate = firstItem.exchangeRate ?? '';
      data.exFactoryPrice = firstItem.exFactoryPrice ?? '';
      data.totalAmountRmb = totalAmount || '';
      data.salesQty = totalQty || '';
      data.amountRmb = totalAmount || '';
      data.oemNo = firstItem.oeNo || data.oemNo || '';

      const validationMessage = validateSalesOrderDraft(data, store.customers);
      if (validationMessage) {
        window.alert(validationMessage);
        return;
      }
      const so = findRecordForModule('salesOrders', data.orderNo);
      data.linkedPurchaseNos = so?.linkedPurchaseNos || [];
      if (items.some((item) => item.currency === 'USD' && (!item.exchangeRate || Number(item.exchangeRate) <= 0))) {
        window.alert('销售明细币种为 USD 时，必须填写汇率。');
        return;
      }
    }

    if (moduleKey === 'customers') {
      const existing = store.customers.find((customer) => customer[idField] === data[idField]);
      data.createdAt = existing?.createdAt || MOCK_TODAY;
      data.updatedAt = MOCK_TODAY;
      data.followStatus = data.followStatus || existing?.followStatus || 'newCustomer';
    }

    if (moduleKey === 'suppliers') {
      const existing = store.suppliers.find((supplier) => supplier[idField] === data[idField]);
      data.createdAt = existing?.createdAt || MOCK_TODAY;
      data.updatedAt = MOCK_TODAY;
    }

    if (moduleKey === 'products') {
      const imageFileInput = form.querySelector('input[name="productImageFile"]');
      const imageFile = imageFileInput?.files?.[0];
      if (imageFile) {
        data.productImage = await uploadProductImageFile(imageFile);
      }
      const productLookupId = String(editingId || data[idField] || '').trim();
      const existing = [...(productListState.rows || []), ...(store.products || [])]
        .find((product) => String(product[idField]) === productLookupId);
      data.updatedAt = MOCK_TODAY;
      data.status = data.status || existing?.status || 'active';
    }

    if (moduleKey === 'financeEntries') {
      const orderNo = data.orderNo || '';
      if (isIncomeType(data.type)) {
        data.linkedSalesNo = orderNo;
        data.linkedPurchaseNo = '';
      } else if (isExpenseType(data.type)) {
        data.linkedPurchaseNo = orderNo;
        data.linkedSalesNo = '';
      } else {
        data.linkedSalesNo = '';
        data.linkedPurchaseNo = '';
      }
    }

    await persistRecord(moduleKey, data);

    comboAbort.abort();
    if (onSubmitDone) onSubmitDone(data);
    editingId = null;
    dialogModule = null;
    renderModule();
  });

  contentEl.querySelector('#form-reset')?.addEventListener('click', () => {
    comboAbort.abort();
    if (onReset) onReset();
    closeDialog({ preserveDetailState: true });
  });
}

function tableWrapper(headers, rows, emptyText, toolbarContent = '', options = {}) {
  const tableClass = options.tableClass ? ` ${options.tableClass}` : '';
  const footerHtml = options.footerHtml || '';

  return `
    <div class="minimal-card management-table-card">
      ${toolbarContent ? `<div class="management-card-header">${toolbarContent}</div>` : ''}
      <div class="table-shell">
        <table class="data-table${tableClass}">
          <thead>
            <tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${rows.length ? rows.join('') : `<tr><td class="empty-row" colspan="${headers.length}">${emptyText}</td></tr>`}
          </tbody>
        </table>
      </div>
      ${footerHtml}
    </div>
  `;
}

function renderPagination(page, pageSize, total, key) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = total === 0 ? 0 : ((safePage - 1) * pageSize) + 1;
  const end = total === 0 ? 0 : Math.min(safePage * pageSize, total);

  return `
    <div class="table-pagination">
      <div class="table-pagination-meta">显示 ${start}-${end} / ${total}</div>
      <div class="table-pagination-actions">
        <button class="btn-secondary" type="button" data-page-nav="${key}" data-page-target="${safePage - 1}" ${safePage <= 1 ? 'disabled' : ''}>上一页</button>
        <span class="table-pagination-current">第 ${safePage} / ${totalPages} 页</span>
        <button class="btn-secondary" type="button" data-page-nav="${key}" data-page-target="${safePage + 1}" ${safePage >= totalPages ? 'disabled' : ''}>下一页</button>
      </div>
    </div>
  `;
}

function toolbarIntro(title, subtitle, extraContent = '') {
  return `
    <div class="toolbar toolbar-between toolbar-actions-right">
      <div class="toolbar-block">
        <div class="card-title toolbar-title">${title}</div>
        ${subtitle ? `<div class="card-subtitle">${subtitle}</div>` : ''}
        ${extraContent}
      </div>
    </div>
  `;
}

function filterCard(title, filterRow, subtitle = '') {
  return `
    <div class="minimal-card sales-filter-card management-filter-card">
      <div class="card-header compact-card-header">
        <div>
          <div class="card-title toolbar-title">${title}</div>
          ${subtitle ? `<div class="card-subtitle">${subtitle}</div>` : ''}
        </div>
      </div>
      <div class="toolbar-embedded-filters">
        <div class="filter-panel">
          ${filterRow}
        </div>
      </div>
    </div>
  `;
}

function moduleToolbar(title, actionsHtml = '') {
  return `
    <div class="toolbar toolbar-between sales-list-toolbar management-toolbar">
      <div class="toolbar-block">
        <div class="card-title toolbar-title">${title}</div>
        <div class="card-subtitle">管理当前模块记录，支持筛选、分页、导出与维护操作</div>
      </div>
      <div class="toolbar-inline-actions">
        ${actionsHtml}
      </div>
    </div>
  `;
}

function modalShell(moduleKey, title, subtitle, formHtml) {
  if (dialogModule !== moduleKey) return '';
  const modalClass = [
    'modal-card',
    moduleKey === 'salesOrders' ? 'sales-detail-modal sales-order-modal-card' : '',
    moduleKey === 'purchaseOrders' ? 'purchase-order-modal-card' : ''
  ].filter(Boolean).join(' ');

  return `
    <div class="modal-backdrop" id="module-modal-overlay">
      <div class="${modalClass}" role="dialog" aria-modal="true" aria-labelledby="module-modal-title">
        <div class="modal-header">
          <div>
            <div id="module-modal-title" class="card-title">${title}</div>
            <div class="card-subtitle">${subtitle}</div>
          </div>
          <button class="icon-btn" type="button" id="module-modal-close" aria-label="关闭"><i class="ph ph-x"></i></button>
        </div>
        ${formHtml}
      </div>
    </div>
  `;
}

function salesDetailModalShell(order) {
  if (dialogModule !== 'salesDetail') return '';

  return `
    <div class="modal-backdrop" id="module-modal-overlay">
      <div class="modal-card sales-detail-modal" role="dialog" aria-modal="true" aria-labelledby="module-modal-title">
        <div class="modal-header">
          <div>
            <div id="module-modal-title" class="card-title">${order ? `销售单详情 · ${sanitize(order.orderNo)}` : '销售单详情'}</div>
            <div class="card-subtitle">${order ? '' : '未找到对应销售单。'}</div>
          </div>
          <button class="icon-btn" type="button" id="module-modal-close" aria-label="关闭"><i class="ph ph-x"></i></button>
        </div>
        ${salesDetailBody(order)}
      </div>
    </div>
  `;
}

function purchaseDetailModalShell(order) {
  if (dialogModule !== 'purchaseDetail') return '';

  return `
    <div class="modal-backdrop" id="module-modal-overlay">
      <div class="modal-card purchase-detail-modal" role="dialog" aria-modal="true" aria-labelledby="module-modal-title">
        <div class="modal-header">
          <div>
            <div id="module-modal-title" class="card-title">${order ? `采购单详情 · ${displayText(order.poNo)}` : '采购单详情'}</div>
            <div class="card-subtitle">${order ? '' : '未找到对应采购单。'}</div>
          </div>
          <button class="icon-btn" type="button" id="module-modal-close" aria-label="关闭"><i class="ph ph-x"></i></button>
        </div>
        ${purchaseDetailBody(order)}
      </div>
    </div>
  `;
}

function shipmentSalesViewModalShell(order) {
  if (dialogModule !== 'shipmentSalesView') return '';
  const linkedPurchase = (order?.linkedPurchaseNos || []).join(', ') || '-';

  return `
    <div class="modal-backdrop" id="module-modal-overlay">
      <div class="modal-card modal-card-compact" role="dialog" aria-modal="true" aria-labelledby="module-modal-title">
        <div class="modal-header">
          <div>
            <div id="module-modal-title" class="card-title">${order ? `销售单查看 · ${sanitize(order.orderNo)}` : '销售单查看'}</div>
            <div class="card-subtitle">${order ? '' : '未找到对应销售单。'}</div>
          </div>
          <button class="icon-btn" type="button" id="module-modal-close" aria-label="关闭"><i class="ph ph-x"></i></button>
        </div>
        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">销售单信息</div>
          <div class="sales-sheet-panel-body single-column">
            ${shipmentInfoLine('销售单号', order?.orderNo)}
            ${shipmentInfoLine('客户编号', order?.customerId)}
            ${shipmentInfoLine('交付日期', order?.deliveryDate)}
            ${shipmentInfoLine('付款条件', order?.paymentTerm)}
            ${shipmentInfoLine('金额(RMB)', formatCurrencyText(order?.amountRmb))}
            ${shipmentInfoLine('状态', plainStatus(order?.status))}
            ${shipmentInfoLine('关联采购', linkedPurchase)}
          </div>
        </section>
      </div>
    </div>
  `;
}

function shipmentPurchaseViewModalShell(order) {
  if (dialogModule !== 'shipmentPurchaseView') return '';

  return `
    <div class="modal-backdrop" id="module-modal-overlay">
      <div class="modal-card modal-card-compact" role="dialog" aria-modal="true" aria-labelledby="module-modal-title">
        <div class="modal-header">
          <div>
            <div id="module-modal-title" class="card-title">${order ? `采购单查看 · ${displayText(order.poNo)}` : '采购单查看'}</div>
            <div class="card-subtitle">${order ? '' : '未找到对应采购单。'}</div>
          </div>
          <button class="icon-btn" type="button" id="module-modal-close" aria-label="关闭"><i class="ph ph-x"></i></button>
        </div>
        <section class="sales-sheet-panel">
          <div class="sales-sheet-panel-title">采购单信息</div>
          <div class="sales-sheet-panel-body single-column">
            ${shipmentInfoLine('采购单号', order?.poNo)}
            ${shipmentInfoLine('供应商', order?.supplier)}
            ${shipmentInfoLine('交付日期', order?.deliveryDate)}
            ${shipmentInfoLine('数量', formatNumberText(order?.qty))}
            ${shipmentInfoLine('单价', formatCurrencyText(order?.unitPrice))}
            ${shipmentInfoLine('总金额', formatCurrencyText(order?.totalAmount))}
            ${shipmentInfoLine('状态', plainStatus(order?.state))}
            ${shipmentInfoLine('关联销售', order?.linkedSalesNo)}
          </div>
        </section>
      </div>
    </div>
  `;
}

function deleteConfirmShell() {
  if (!pendingDelete) return '';

  const entityLabel = deleteEntityLabels[pendingDelete.moduleKey] || '记录';

  return `
    <div class="modal-backdrop" id="delete-confirm-overlay">
      <div class="modal-card modal-card-compact" role="dialog" aria-modal="true" aria-labelledby="delete-confirm-title">
        <div class="modal-header">
          <div>
            <div id="delete-confirm-title" class="card-title">确认删除</div>
            <div class="card-subtitle">此操作将删除后端数据，删除后不可恢复。</div>
          </div>
          <button class="icon-btn" type="button" id="delete-confirm-close" aria-label="关闭"><i class="ph ph-x"></i></button>
        </div>
        <div class="confirm-copy">
          确定要删除 <strong>${entityLabel}</strong> <span class="confirm-target">${pendingDelete.idValue}</span> 吗？
        </div>
        <div class="stack confirm-actions">
          <button class="btn-secondary" type="button" id="delete-confirm-cancel">取消</button>
          <button class="btn-danger" type="button" id="delete-confirm-submit">确认删除</button>
        </div>
      </div>
    </div>
  `;
}

function resetDialogState(options = {}) {
  dialogModule = null;
  editingId = null;
  imagePreviewState = null;

  if (options.preserveDetailState) return;

  detailId = null;
  detailReadOnly = false;
}

function closeDialog(options = {}) {
  resetDialogState(options);
  renderModule();
}

function openCreateModal(moduleKey) {
  editingId = null;
  detailId = null;
  detailReadOnly = false;
  dialogModule = moduleKey;
  if (moduleKey === 'salesOrders') {
    void warmSalesProductCatalog();
  }
  renderModule();
}

async function openSalesDetail(orderNo, options = {}) {
  await fetchRecordForModule('salesOrders', orderNo).catch(() => null);
  detailId = orderNo;
  editingId = null;
  detailReadOnly = !!options.readOnly;
  dialogModule = 'salesDetail';
  renderModule();
}

async function openPurchaseDetail(poNo, options = {}) {
  await fetchRecordForModule('purchaseOrders', poNo).catch(() => null);
  detailId = poNo;
  editingId = null;
  detailReadOnly = !!options.readOnly;
  dialogModule = 'purchaseDetail';
  renderModule();
}

function openShipmentSalesView(orderNo) {
  void openSalesDetail(orderNo, { readOnly: true });
}

function openShipmentPurchaseView(poNo) {
  void openPurchaseDetail(poNo, { readOnly: true });
}

function openImagePreview(src, title) {
  imagePreviewState = { src, title: title || '产品图片预览' };
  dialogModule = 'imagePreview';
  renderModule();
}

function imagePreviewModalShell() {
  if (dialogModule !== 'imagePreview' || !imagePreviewState?.src) return '';

  return `
    <div class="modal-backdrop" id="module-modal-overlay">
      <div class="modal-card image-preview-modal" role="dialog" aria-modal="true" aria-labelledby="module-modal-title">
        <div class="modal-header">
          <div>
            <div id="module-modal-title" class="card-title">${sanitize(imagePreviewState.title)}</div>
            <div class="card-subtitle">点击遮罩或右上角关闭。</div>
          </div>
          <button class="icon-btn" type="button" id="module-modal-close" aria-label="关闭"><i class="ph ph-x"></i></button>
        </div>
        <div class="image-preview-stage">
          <img src="${sanitize(imagePreviewState.src)}" alt="${sanitize(imagePreviewState.title)}">
        </div>
      </div>
    </div>
  `;
}

function bindModalDismiss() {
  contentEl.querySelector('#module-modal-close')?.addEventListener('click', () => {
    closeDialog();
  });

  contentEl.querySelector('#module-modal-overlay')?.addEventListener('click', (event) => {
    if (event.target.id !== 'module-modal-overlay') return;
    closeDialog();
  });
}

function bindProductImagePreview() {
  contentEl.querySelectorAll('[data-preview-image]').forEach((button) => {
    button.addEventListener('click', () => {
      openImagePreview(button.dataset.previewImage, button.dataset.previewTitle || '产品图片预览');
    });
  });
}

function bindDeleteConfirm() {
  contentEl.querySelector('#delete-confirm-close')?.addEventListener('click', closeDeleteConfirm);
  contentEl.querySelector('#delete-confirm-cancel')?.addEventListener('click', closeDeleteConfirm);
  contentEl.querySelector('#delete-confirm-submit')?.addEventListener('click', confirmDelete);
  contentEl.querySelector('#delete-confirm-overlay')?.addEventListener('click', (event) => {
    if (event.target.id !== 'delete-confirm-overlay') return;
    closeDeleteConfirm();
  });
}

async function openEditModalFromLinkedCell(moduleKey, idValue) {
  await fetchRecordForModule(moduleKey, idValue).catch(() => null);
  detailId = null;
  detailReadOnly = false;
  editingId = idValue;
  dialogModule = moduleKey;
  renderModule();
}

function bindSalesDetail() {
  contentEl.querySelectorAll('[data-view-order]').forEach((btn) => {
    btn.addEventListener('click', async (event) => {
      event.preventDefault();
      await openEditModalFromLinkedCell('salesOrders', btn.dataset.viewOrder);
    });
  });
}

function bindPurchaseDetail() {
  contentEl.querySelectorAll('[data-view-purchase]').forEach((btn) => {
    btn.addEventListener('click', async (event) => {
      event.preventDefault();
      await openEditModalFromLinkedCell('purchaseOrders', btn.dataset.viewPurchase);
    });
  });
}

function bindShipmentOrderViews() {
  contentEl.querySelectorAll('[data-view-shipment-sales]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      openShipmentSalesView(btn.dataset.viewShipmentSales);
    });
  });
  contentEl.querySelectorAll('[data-view-shipment-purchase]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      openShipmentPurchaseView(btn.dataset.viewShipmentPurchase);
    });
  });
}

function bindProductFormMedia() {
  const form = contentEl.querySelector('#module-form');
  if (!form) return;

  const picker = form.querySelector('[data-product-image-picker]');
  const clearBtn = form.querySelector('[data-product-image-clear]');
  const fileInput = form.querySelector('input[name="productImageFile"]');
  const hiddenInput = form.querySelector('input[name="productImage"]');

  if (!picker || !fileInput || !hiddenInput) return;

  if (picker.dataset.bound !== 'true') {
    picker.dataset.bound = 'true';
    picker.addEventListener('click', (event) => {
      if (event.target.closest('[data-product-image-clear]')) return;
      const activeFileInput = form.querySelector('input[name="productImageFile"]');
      activeFileInput?.click();
    });
  }

  if (clearBtn && clearBtn.dataset.bound !== 'true') {
    clearBtn.dataset.bound = 'true';
    clearBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      fileInput.value = '';
      hiddenInput.value = '';
      picker.innerHTML = `
      <div class="product-form-media-placeholder"><i class="ph ph-image-square"></i><span>点击上传图片</span></div>
      <button class="product-form-media-remove is-hidden" type="button" data-product-image-clear aria-label="清除图片">
        <i class="ph ph-x"></i>
      </button>
      <input name="productImageFile" type="file" accept="image/*" class="product-form-media-input">
      `;
      bindProductFormMedia();
    });
  }

  if (fileInput.dataset.bound !== 'true') {
    fileInput.dataset.bound = 'true';
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        picker.innerHTML = `
        <img class="product-form-media-preview" src="${sanitize(String(reader.result || ''))}" alt="产品图片预览">
        <button class="product-form-media-remove" type="button" data-product-image-clear aria-label="清除图片">
          <i class="ph ph-x"></i>
        </button>
        <input name="productImageFile" type="file" accept="image/*" class="product-form-media-input">
      `;
      const replacementInput = picker.querySelector('input[name="productImageFile"]');
      if (replacementInput && fileInput.files) {
        const dt = new DataTransfer();
        dt.items.add(file);
        replacementInput.files = dt.files;
      }
      bindProductFormMedia();
      };
      reader.readAsDataURL(file);
    });
  }
}

function bindHeaderFilters(filterState, scope = headerFiltersEl) {
  const filterRow = scope?.querySelector('.purchase-filter-row');
  if (!filterRow) return;
  filterRow.querySelectorAll('[data-filter]').forEach((input) => {
    const updateFilter = () => {
      filterState[input.dataset.filter] = input.value;
      if (filterState === productFilters) {
        productPage = 1;
        void refreshProductsModule({ force: true });
        return;
      }
      if (filterState === supplierFilters) {
        supplierPage = 1;
        void refreshSuppliersModule({ force: true });
        return;
      }
      if (filterState === salesFilters) {
        salesPage = 1;
        void refreshSalesModule({ force: true });
        return;
      }
      if (filterState === purchaseFilters) {
        purchasePage = 1;
        void refreshPurchaseModule({ force: true });
        return;
      }
      renderModule();
    };
    input.addEventListener('input', updateFilter);
    input.addEventListener('change', updateFilter);
  });
}

function renderFilterCombo(name, currentValue, options) {
  const normalizeOption = (option) => (typeof option === 'object'
    ? { value: option.value, label: option.label ?? option.value }
    : { value: option, label: option });
  const normalizedOptions = options.map(normalizeOption);
  const optionLabelByValue = new Map(normalizedOptions.map((option) => [option.value, option.label]));
  const selectedValues = Array.isArray(currentValue) ? currentValue : (currentValue ? [currentValue] : []);
  const isMulti = Array.isArray(currentValue);
  const displayValue = !selectedValues.length
    ? '全部'
    : (isMulti
      ? (selectedValues.length <= 2 ? selectedValues.map((value) => optionLabelByValue.get(value) || value).join(', ') : `已选 ${selectedValues.length} 项`)
      : (optionLabelByValue.get(selectedValues[0]) || selectedValues[0]));
  const optionButtons = isMulti
    ? [
      `
        <label class="combo-check-option combo-check-option-all" data-filter-combo-option="${sanitize(name)}" data-value="">
          <input type="checkbox" class="combo-check-input" ${selectedValues.length ? '' : 'checked'}>
          <span class="combo-check-box"></span>
          <span class="combo-check-label">全部</span>
        </label>
      `,
      ...normalizedOptions.map((option) => (
        `
          <label class="combo-check-option" data-filter-combo-option="${sanitize(name)}" data-value="${sanitize(option.value)}">
            <input type="checkbox" class="combo-check-input" ${selectedValues.includes(option.value) ? 'checked' : ''}>
            <span class="combo-check-box"></span>
            <span class="combo-check-label">${sanitize(option.label)}</span>
          </label>
        `
      ))
    ].join('')
    : [
      `<button class="combo-box-option" type="button" data-filter-combo-option="${sanitize(name)}" data-value="">全部</button>`,
      ...normalizedOptions.map((option) => (
        `<button class="combo-box-option" type="button" data-filter-combo-option="${sanitize(name)}" data-value="${sanitize(option.value)}" data-label="${sanitize(option.label)}">${sanitize(option.label)}</button>`
      ))
    ].join('');

  return `
    <div class="combo-box filter-combo" data-filter-combo="${sanitize(name)}" data-multi="${isMulti ? 'true' : 'false'}">
      <input type="text" readonly value="${sanitize(displayValue)}" aria-label="${sanitize(name)}">
      <input type="hidden" data-filter="${sanitize(name)}" value="${sanitize(JSON.stringify(selectedValues))}">
      <button class="combo-box-toggle" type="button" aria-label="切换下拉选项">
        <i class="ph ph-caret-down"></i>
      </button>
      <div class="combo-box-menu">${optionButtons}</div>
    </div>
  `;
}

function renderFormCombo(name, currentValue, options, placeholder = '请选择', config = {}) {
  const normalized = currentValue ?? '';
  const searchable = !!config.searchable;
  const matched = options.find((option) => {
    const optionValue = typeof option === 'object' ? option.value : option;
    return optionValue === normalized;
  });
  const displayValue = matched
    ? (typeof matched === 'object' ? matched.label : matched)
    : (normalized === '__custom__' ? '自定义' : (normalized || placeholder));
  const optionButtons = options.map((option) => {
    const optionValue = typeof option === 'object' ? option.value : option;
    const optionLabel = typeof option === 'object' ? option.label : option;
    return `<button class="combo-box-option" type="button" data-form-combo-option="${sanitize(name)}" data-value="${sanitize(optionValue)}" data-label="${sanitize(optionLabel)}">${sanitize(optionLabel)}</button>`;
  }).join('');

  return `
    <div class="combo-box form-combo ${searchable ? 'form-combo-searchable' : ''}" data-form-combo="${sanitize(name)}" data-searchable="${searchable ? 'true' : 'false'}">
      <input
        type="text"
        ${searchable ? '' : 'readonly'}
        value="${sanitize(searchable && !matched ? '' : displayValue)}"
        placeholder="${sanitize(placeholder)}"
        aria-label="${sanitize(name)}"
        autocomplete="off"
        data-form-combo-display
        data-placeholder="${sanitize(placeholder)}"
      >
      <input type="hidden" name="${sanitize(name)}" value="${sanitize(normalized)}">
      <button class="combo-box-toggle" type="button" aria-label="切换下拉选项">
        <i class="ph ph-caret-down"></i>
      </button>
      <div class="combo-box-menu">${optionButtons}</div>
    </div>
  `;
}

function bindFilterCombos(scope, filterState) {
  scope?.querySelectorAll('[data-filter-combo]').forEach((combo) => {
    if (combo.dataset.bound === 'true') return;
    combo.dataset.bound = 'true';

    const field = combo.dataset.filterCombo;
    const isMulti = combo.dataset.multi === 'true';
    const displayInput = combo.querySelector('input[readonly]');
    const hiddenInput = combo.querySelector(`input[type="hidden"][data-filter="${field}"]`);
    const toggle = combo.querySelector('.combo-box-toggle');
    const options = combo.querySelectorAll('[data-filter-combo-option]');
    const optionLabel = (value) => combo.querySelector(`[data-filter-combo-option][data-value="${CSS.escape(value)}"]`)?.dataset.label || value;

    const close = () => combo.classList.remove('open');
    const open = () => combo.classList.add('open');

    const readValues = () => {
      if (!isMulti) return hiddenInput.value || '';
      try {
        const parsed = JSON.parse(hiddenInput.value || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    };

    const writeValues = (values) => {
      if (!isMulti) {
        hiddenInput.value = values || '';
        displayInput.value = values ? optionLabel(values) : '全部';
        return;
      }
      const selectedValues = Array.isArray(values) ? values : [];
      hiddenInput.value = JSON.stringify(selectedValues);
      displayInput.value = !selectedValues.length
        ? '全部'
        : (selectedValues.length <= 2 ? selectedValues.map(optionLabel).join(', ') : `已选 ${selectedValues.length} 项`);
      options.forEach((option) => {
        const optionValue = option.dataset.value || '';
        const checked = optionValue ? selectedValues.includes(optionValue) : !selectedValues.length;
        option.classList.toggle('active', checked);
        const checkbox = option.querySelector('.combo-check-input');
        if (checkbox) checkbox.checked = checked;
      });
    };

    writeValues(readValues());

    const toggleOpen = (event) => {
      event.preventDefault();
      document.querySelectorAll('.filter-combo.open').forEach((node) => {
        if (node !== combo) node.classList.remove('open');
      });
      combo.classList.toggle('open');
    };

    displayInput?.addEventListener('click', toggleOpen);
    toggle?.addEventListener('click', toggleOpen);

    options.forEach((option) => {
      option.addEventListener('click', (event) => {
        if (isMulti) event.preventDefault();
        const value = option.dataset.value || '';
        if (!isMulti) {
          writeValues(value);
        filterState[field] = value;
        if (filterState === productFilters) {
          productPage = 1;
          close();
          void refreshProductsModule({ force: true });
          return;
        }
        if (filterState === supplierFilters) {
          supplierPage = 1;
          close();
          void refreshSuppliersModule({ force: true });
          return;
        }
        close();
        renderModule();
        return;
      }

        let nextValues = readValues();
        if (!value) {
          nextValues = [];
        } else if (nextValues.includes(value)) {
          nextValues = nextValues.filter((item) => item !== value);
        } else {
          nextValues = [...nextValues, value];
        }

        writeValues(nextValues);
        filterState[field] = nextValues;
        if (filterState === productFilters) {
          productPage = 1;
          void refreshProductsModule({ force: true });
          return;
        }
        if (filterState === supplierFilters) {
          supplierPage = 1;
          void refreshSuppliersModule({ force: true });
          return;
        }
        renderModule();
      });
    });

    document.addEventListener('click', (event) => {
      if (!combo.contains(event.target)) close();
    });
  });
}

function bindPagination(key) {
  contentEl.querySelectorAll(`[data-page-nav="${key}"]`).forEach((button) => {
    button.addEventListener('click', () => {
      const target = Number(button.dataset.pageTarget || 1);
      if (key === 'products') {
        productPage = Math.max(1, target);
        void refreshProductsModule({ force: true });
        return;
      }
      if (key === 'suppliers') {
        supplierPage = Math.max(1, target);
        void refreshSuppliersModule({ force: true });
        return;
      }
      if (key === 'salesOrders') {
        salesPage = Math.max(1, target);
        void refreshSalesModule({ force: true });
        return;
      }
      if (key === 'purchaseOrders') {
        purchasePage = Math.max(1, target);
        void refreshPurchaseModule({ force: true });
        return;
      }
      if (key === 'shipments') {
        shipmentPage = Math.max(1, target);
        void refreshShipmentModule({ force: true });
        return;
      }
      renderModule();
    });
  });
}

function bindSidebarToggle() {
  if (!sidebarToggleBtn || sidebarToggleBtn.dataset.bound) return;
  if (window.innerWidth > 768) {
    setSidebarCollapsed(loadSidebarCollapsedState());
  } else {
    setSidebarCollapsed(false);
  }
  sidebarToggleBtn.dataset.bound = 'true';
  sidebarToggleBtn.addEventListener('click', () => {
    if (window.innerWidth <= 768) {
      setSidebarOpen(!document.body.classList.contains('sidebar-open'));
      return;
    }
    setSidebarCollapsed(!document.body.classList.contains('sidebar-collapsed'));
  });
  sidebarBackdrop?.addEventListener('click', () => {
    setSidebarOpen(false);
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth <= 768) {
      setSidebarCollapsed(false);
      return;
    }
    setSidebarOpen(false);
    setSidebarCollapsed(loadSidebarCollapsedState());
  });
  navItems.forEach((item) => {
    if (item.dataset.sidebarBound) return;
    item.dataset.sidebarBound = 'true';
    item.addEventListener('click', () => {
      if (window.innerWidth <= 768) {
        setSidebarOpen(false);
      }
    });
  });
}

function collectDetailValues(root) {
  const fields = Array.from(root.querySelectorAll('[data-field]'));
  const groups = fields.reduce((acc, el) => {
    const field = el.dataset.field;
    if (!field) return acc;
    acc[field] = acc[field] || [];
    acc[field].push(el);
    return acc;
  }, {});
  return Object.entries(groups).reduce((acc, [field, elements]) => {
    const target = elements[0];
    if (!target) return acc;
    let value = target.value;
    if (target.tagName === 'INPUT' && target.type === 'number') {
      value = value === '' ? '' : Number(value);
    }
    acc[field] = value;
    return acc;
  }, {});
}

function bindDetailSync(root) {
  const fields = Array.from(root.querySelectorAll('[data-field]'));
  const groups = fields.reduce((acc, el) => {
    const field = el.dataset.field;
    if (!field) return acc;
    acc[field] = acc[field] || [];
    acc[field].push(el);
    return acc;
  }, {});
  Object.values(groups).forEach((elements) => {
    elements.forEach((el) => {
      el.addEventListener('input', () => {
        const value = el.value;
        elements.forEach((other) => {
          if (other === el) return;
          other.value = value;
        });
      });
    });
  });
}

function bindDetailSaves() {
  const modalCard = contentEl.querySelector('.modal-card');
  if (modalCard) bindDetailSync(modalCard);

  const salesSave = contentEl.querySelector('[data-sales-detail-save]');
  if (salesSave) {
    salesSave.addEventListener('click', async () => {
      const detailOrder = findRecordForModule('salesOrders', detailId);
      if (!detailOrder) return;
      const values = collectDetailValues(salesSave.closest('.modal-card') || contentEl);
      await persistRecord('salesOrders', { ...detailOrder, ...values });
      renderModule();
    });
  }

  const purchaseSave = contentEl.querySelector('[data-purchase-detail-save]');
  if (purchaseSave) {
    purchaseSave.addEventListener('click', async () => {
      const detailOrder = findRecordForModule('purchaseOrders', detailId);
      if (!detailOrder) return;
      const values = collectDetailValues(purchaseSave.closest('.modal-card') || contentEl);
      await persistRecord('purchaseOrders', { ...detailOrder, ...values });
      renderModule();
    });
  }
}

function shiftDate(dateStr, deltaDays) {
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  date.setDate(date.getDate() + deltaDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildDateRange(endDate, days, direction = 'past') {
  return Array.from({ length: days }, (_, index) => {
    const delta = direction === 'future' ? index : index - (days - 1);
    return shiftDate(endDate, delta);
  });
}

function shortDateLabel(dateStr) {
  return sanitize((dateStr || '').slice(5).replace('-', '/'));
}

function buildDashboardFinanceSeries(days = 7) {
  const labels = buildDateRange(MOCK_TODAY, days, 'past');
  const incomeMap = new Map(labels.map((label) => [label, 0]));
  const expenseMap = new Map(labels.map((label) => [label, 0]));

  store.financeEntries.forEach((entry) => {
    if (incomeMap.has(entry.date) && isIncomeType(entry.type)) {
      incomeMap.set(entry.date, incomeMap.get(entry.date) + Number(entry.amount || 0));
    }
    if (expenseMap.has(entry.date) && isExpenseType(entry.type)) {
      expenseMap.set(entry.date, expenseMap.get(entry.date) + Number(entry.amount || 0));
    }
  });

  return {
    labels,
    income: labels.map((label) => incomeMap.get(label) || 0),
    expense: labels.map((label) => expenseMap.get(label) || 0)
  };
}

function buildDashboardDeliverySeries(days = 7) {
  const labels = buildDateRange(MOCK_TODAY, days, 'future');
  const createMap = () => new Map(labels.map((label) => [label, 0]));
  const salesMap = createMap();
  const purchaseMap = createMap();
  const shipmentMap = createMap();

  store.salesOrders.forEach((entry) => {
    if (salesMap.has(entry.deliveryDate)) salesMap.set(entry.deliveryDate, salesMap.get(entry.deliveryDate) + 1);
  });
  store.purchaseOrders.forEach((entry) => {
    if (purchaseMap.has(entry.deliveryDate)) purchaseMap.set(entry.deliveryDate, purchaseMap.get(entry.deliveryDate) + 1);
  });
  store.shipments.forEach((entry) => {
    if (shipmentMap.has(entry.deliveryDate)) shipmentMap.set(entry.deliveryDate, shipmentMap.get(entry.deliveryDate) + 1);
  });

  return {
    labels,
    sales: labels.map((label) => salesMap.get(label) || 0),
    purchase: labels.map((label) => purchaseMap.get(label) || 0),
    shipment: labels.map((label) => shipmentMap.get(label) || 0)
  };
}

function buildLineChartGeometry(values, width, height, padding, maxValue) {
  const safeValues = values.length ? values : [0];
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;
  const step = safeValues.length > 1 ? innerWidth / (safeValues.length - 1) : 0;
  const points = safeValues.map((value, index) => {
    const x = padding + step * index;
    const y = padding + innerHeight - (Number(value || 0) / maxValue) * innerHeight;
    return { x, y, value: Number(value || 0) };
  });
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;
  return { points, line, area };
}

function renderDashboardLineChart(title, subtitle, labels, series) {
  const width = 640;
  const height = 240;
  const padding = 24;
  const maxValue = Math.max(1, ...series.flatMap((item) => item.values.map((value) => Number(value || 0))));
  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((step) => {
    const y = padding + (height - padding * 2) * (1 - step);
    return `<line x1="${padding}" y1="${y}" x2="${width - padding}" y2="${y}" class="dashboard-grid-line"></line>`;
  }).join('');
  const preparedSeries = series.map((item) => ({
    ...item,
    chart: buildLineChartGeometry(item.values, width, height, padding, maxValue)
  }));

  return `
    <div class="minimal-card dashboard-chart-card chart-card">
      <div class="dashboard-card-head card-header">
        <div>
          <div class="card-title">${title}</div>
          <div class="card-subtitle">${subtitle}</div>
        </div>
        <div class="dashboard-chart-legend">
          ${preparedSeries.map((item) => `
            <span class="dashboard-legend-item">
              <span class="dashboard-legend-swatch ${item.tone}"></span>
              <span>${item.label}</span>
            </span>
          `).join('')}
        </div>
      </div>
      <div class="dashboard-line-chart chart-container">
        <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
          ${gridLines}
          ${preparedSeries.map((item) => `<path d="${item.chart.area}" class="dashboard-line-area ${item.tone}"></path>`).join('')}
          ${preparedSeries.map((item) => `<path d="${item.chart.line}" class="dashboard-line-stroke ${item.tone}"></path>`).join('')}
          ${preparedSeries.map((item) => item.chart.points.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="4" class="dashboard-point ${item.tone}"></circle>`).join('')).join('')}
        </svg>
      </div>
      <div class="dashboard-axis-labels">
        ${labels.map((label) => `<span>${shortDateLabel(label)}</span>`).join('')}
      </div>
    </div>
  `;
}

function renderDashboardBarChart(title, subtitle, items) {
  const maxValue = Math.max(1, ...items.map((item) => Number(item.value || 0)));
  return `
    <div class="minimal-card dashboard-chart-card chart-card">
      <div class="dashboard-card-head card-header">
        <div>
          <div class="card-title">${title}</div>
          <div class="card-subtitle">${subtitle}</div>
        </div>
      </div>
      <div class="dashboard-bar-chart chart-container bar-chart-container">
        ${items.map((item) => `
          <div class="dashboard-bar-item">
            <div class="dashboard-bar-value">${sanitize(String(item.value))}</div>
            <div class="dashboard-bar-track">
              <div class="dashboard-bar-fill ${item.tone}" style="height:${Number(item.value || 0) ? Math.max(12, Math.round(Number(item.value || 0) / maxValue * 100)) : 0}%"></div>
            </div>
            <div class="dashboard-bar-label">${item.label}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderDashboardGroupedBarChart(title, subtitle, labels, series) {
  const maxValue = Math.max(1, ...series.flatMap((item) => item.values.map((value) => Number(value || 0))));
  return `
    <div class="minimal-card dashboard-chart-card chart-card">
      <div class="dashboard-card-head card-header">
        <div>
          <div class="card-title">${title}</div>
          <div class="card-subtitle">${subtitle}</div>
        </div>
        <div class="dashboard-chart-legend">
          ${series.map((item) => `
            <span class="dashboard-legend-item">
              <span class="dashboard-legend-swatch ${item.tone}"></span>
              <span>${item.label}</span>
            </span>
          `).join('')}
        </div>
      </div>
      <div class="dashboard-grouped-bars chart-container bar-chart-container">
        ${labels.map((label, index) => `
          <div class="dashboard-group">
            <div class="dashboard-group-bars">
              ${series.map((item) => `
                <div class="dashboard-group-bar ${item.tone}" style="height:${Math.max(10, Math.round(Number(item.values[index] || 0) / maxValue * 100))}%"></div>
              `).join('')}
            </div>
            <div class="dashboard-group-label">${shortDateLabel(label)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderDashboardHealthCard(metrics) {
  return `
    <div class="minimal-card dashboard-chart-card dashboard-health-card chart-card">
      <div class="dashboard-card-head card-header">
        <div>
          <div class="card-title">经营体征</div>
          <div class="card-subtitle">按当前 CRM 后端数据自动生成</div>
        </div>
      </div>
      <div class="dashboard-health-list chart-container">
        ${metrics.map((metric) => `
          <div class="dashboard-health-item">
            <div class="dashboard-health-meta">
              <span>${metric.label}</span>
              <strong>${metric.value}</strong>
            </div>
            <div class="dashboard-health-track">
              <div class="dashboard-health-fill ${metric.tone}" style="width:${Math.max(8, Math.min(metric.percent, 100))}%"></div>
            </div>
            <div class="dashboard-health-note">${metric.note}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderDashboard() {
  const summary = dashboardState.summary || buildDashboardViewModel(null);
  const flowRows = summary.flowRows || [];
  const lowStockRows = summary.lowStockRows || [];
  const financeTrend = summary.financeTrend;
  const deliveryTrend = summary.deliveryTrend;
  const healthMetrics = (summary.healthMetrics || []).map((metric) => ({
    ...metric,
    value: metric.label === '净现金留存' ? toCurrency(metric.value) : metric.value,
    note: metric.label === '净现金留存'
      ? metric.note.replace(/回款 (\d+(?:\.\d+)?) \/ 支出 (\d+(?:\.\d+)?)/, (_, income, expense) => `回款 ${toCurrency(Number(income))} / 支出 ${toCurrency(Number(expense))}`)
      : metric.note
  }));

  const volumeItems = [
    { label: '客户', value: summary.totals.customers, tone: 'tone-blue' },
    { label: 'SKU', value: summary.totals.products, tone: 'tone-emerald' },
    { label: '销售', value: summary.totals.salesOrders, tone: 'tone-violet' },
    { label: '采购', value: summary.totals.purchaseOrders, tone: 'tone-amber' },
    { label: '发货', value: summary.totals.shipments, tone: 'tone-blue' },
    { label: '流水', value: summary.totals.financeEntries, tone: 'tone-violet' }
  ];

  contentEl.innerHTML = `
    <div class="analytics-container dashboard-stack">
      <div class="analytics-grid-row-2">
        ${renderDashboardLineChart('资金趋势', '近 7 日回款与支出波动', financeTrend.labels, [
          { label: '回款', values: financeTrend.income, tone: 'tone-blue' },
          { label: '支出', values: financeTrend.expense, tone: 'tone-amber' }
        ])}
        ${renderDashboardBarChart('业务体量', '当前 CRM 各模块数据规模', volumeItems)}
      </div>
      <div class="analytics-grid-row-3 dashboard-chart-grid-compact">
        ${renderDashboardGroupedBarChart('交付节奏', '未来 7 日销售 / 采购 / 发货排期', deliveryTrend.labels, [
          { label: '销售', values: deliveryTrend.sales, tone: 'tone-blue' },
          { label: '采购', values: deliveryTrend.purchase, tone: 'tone-violet' },
          { label: '发货', values: deliveryTrend.shipment, tone: 'tone-emerald' }
        ])}
        ${renderDashboardHealthCard(healthMetrics)}
      </div>
      <div class="analytics-grid-row-4 dashboard-detail-grid">
        <div class="minimal-card dashboard-list-card news-card">
          <div class="dashboard-card-head">
            <div>
              <div class="card-title">交付关注</div>
              <div class="card-subtitle">未来 7 天内需重点推进的订单与发货</div>
            </div>
          </div>
          <table class="data-table">
            <thead><tr><th>单号</th><th>类型</th><th>交付日</th><th>状态</th></tr></thead>
            <tbody>
              ${flowRows.map((row) => `<tr><td>${row.id}</td><td>${row.type}</td><td>${row.deliveryDate}</td><td>${statusBadge(row.status)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty-row">暂无临近交付</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="minimal-card dashboard-list-card timeline-card">
          <div class="dashboard-card-head">
            <div>
              <div class="card-title">库存风险</div>
              <div class="card-subtitle">优先处理低于安全阈值的产品</div>
            </div>
          </div>
          <table class="data-table">
            <thead><tr><th>公司编号</th><th>品名</th><th>库存</th><th>状态</th></tr></thead>
            <tbody>
              ${lowStockRows.map((product) => `<tr><td>${product.companyNo || '-'}</td><td>${product.productName || '-'}</td><td>${product.stockQty}/${product.stockThreshold}</td><td>${statusBadge(product.status)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty-row">暂无库存预警</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function customerInitial() {
  return store.customers.find((x) => x.id === editingId) || {
    id: `C${String(Date.now()).slice(-4)}`,
    customerName: '',
    phone: '',
    fax: '',
    mobile: '',
    address: '',
    postalCode: '',
    contactPerson: '',
    title: '',
    communicationMethod: '',
    followStatus: 'newCustomer',
    createdAt: '2026-03-08',
    updatedAt: '2026-03-08'
  };
}

function supplierInitial() {
  return store.suppliers.find((x) => x.supplierNo === editingId) || {
    supplierNo: `S${String(Date.now()).slice(-5)}`,
    supplierName: '',
    contactPerson: '',
    title: '',
    mobile: '',
    phone: '',
    fax: '',
    address: '',
    website: '',
    email: '',
    qq: '',
    wechat: '',
    remarks: '',
    createdAt: MOCK_TODAY,
    updatedAt: MOCK_TODAY
  };
}

function renderSuppliers(query) {
  const supplierFilterOptions = buildSupplierFilterOptions(store.suppliers);
  const rows = supplierListState.rows || [];
  const totalRows = Number(supplierListState.total || 0);
  const totalPages = Math.max(1, Math.ceil(totalRows / SUPPLIER_PAGE_SIZE));
  supplierPage = Math.min(Math.max(supplierPage, 1), totalPages);
  const initial = supplierInitial();
  const fields = [
    { name: 'supplierNo', label: '供应商编号', required: true },
    { name: 'supplierName', label: '供应商名称', required: true },
    { name: 'contactPerson', label: '联系人' },
    { name: 'title', label: '职务' },
    { name: 'mobile', label: '手机' },
    { name: 'phone', label: '电话' },
    { name: 'fax', label: '传真' },
    { name: 'website', label: '网站' },
    { name: 'email', label: '邮箱' },
    { name: 'qq', label: 'QQ' },
    { name: 'wechat', label: '微信' },
    { name: 'address', label: '地址', full: true },
    { name: 'remarks', label: '备注', type: 'textarea', full: true }
  ];

  const filterRow = `
    <div class="purchase-filter-row supplier-filter-row">
      <div class="purchase-filter-item">
        <label>供应商编号</label>
        ${renderFilterCombo('supplierNo', supplierFilters.supplierNo, supplierFilterOptions.supplierNo)}
      </div>
      <div class="purchase-filter-item">
        <label>供应商名称</label>
        ${renderFilterCombo('supplierName', supplierFilters.supplierName, supplierFilterOptions.supplierName)}
      </div>
      <div class="purchase-filter-item">
        <label>联系人</label>
        <input type="text" placeholder="联系人" data-filter="contactPerson" value="${sanitize(supplierFilters.contactPerson)}">
      </div>
      <div class="purchase-filter-item">
        <label>电话</label>
        <input type="text" placeholder="电话" data-filter="phone" value="${sanitize(supplierFilters.phone)}">
      </div>
      <div class="purchase-filter-item">
        <label>手机</label>
        <input type="text" placeholder="手机" data-filter="mobile" value="${sanitize(supplierFilters.mobile)}">
      </div>
    </div>
  `;

  const table = tableWrapper(
    ['供应商编号', '供应商名称', '联系人', '职务', '手机', '电话', '传真', '地址', '网站', '邮箱', '备注', '操作'],
    rows.map((x) => `
      <tr>
        <td class="col-id">${x.supplierNo}</td>
        <td class="col-supplier-name">
          <span class="cell-ellipsis" title="${sanitize(x.supplierName || '-')}">${x.supplierName || '-'}</span>
        </td>
        <td class="col-contact">${x.contactPerson || '-'}</td>
        <td class="col-title">${x.title || '-'}</td>
        <td class="col-mobile">${x.mobile || '-'}</td>
        <td class="col-phone">${x.phone || '-'}</td>
        <td class="col-fax">${x.fax || '-'}</td>
        <td class="col-address cell-wrap">${x.address || '-'}</td>
        <td class="col-website cell-wrap">${x.website || '-'}</td>
        <td class="col-email">${x.email || '-'}</td>
        <td class="col-remarks cell-wrap">${x.remarks || '-'}</td>
        <td class="col-actions">${renderSupplierActionButtonsHtml(sanitize(x.supplierNo))}</td>
      </tr>
    `),
    '暂无供应商数据',
    moduleToolbar('供应商档案列表', `
      <button class="btn-primary" type="button" data-page-create="suppliers">
        <i class="ph ph-plus"></i>新建供应商
      </button>
      <button class="select-btn" type="button" data-page-export="suppliers">
        <i class="ph ph-download-simple"></i>导出
      </button>
    `),
    {
      tableClass: 'supplier-table',
      footerHtml: renderPagination(supplierPage, SUPPLIER_PAGE_SIZE, totalRows, 'suppliers')
    }
  );

  const modal = modalShell(
    'suppliers',
    editingId ? '编辑供应商' : '新建供应商',
    '',
    makeForm(fields, initial, { title: '', resetLabel: '取消', cardClass: 'modal-form' })
  );

  contentEl.innerHTML = `${filterCard('筛选条件', filterRow, '')}${table}${modal}${deleteConfirmShell()}`;
  wireRowActions('suppliers', 'supplierNo');
  bindPagination('suppliers');
  bindHeaderFilters(supplierFilters, contentEl);
  bindFilterCombos(contentEl, supplierFilters);
  contentEl.querySelector('[data-page-create="suppliers"]')?.addEventListener('click', () => openCreateModal('suppliers'));
  contentEl.querySelector('[data-page-export="suppliers"]')?.addEventListener('click', exportCurrent);
  bindModalDismiss();
  bindDeleteConfirm();
  bindForm('suppliers', 'supplierNo');
}

function renderCustomers(query) {
  const rows = store.customers.filter((x) => `${x.id}${x.customerName}${x.phone}${x.fax}${x.mobile}${x.address}${x.postalCode}${x.contactPerson}${x.title}${x.communicationMethod}${x.followStatus}${customerFollowStatusLabel(x.followStatus)}`.toLowerCase().includes(query.toLowerCase()));
  const initial = customerInitial();
  const fields = [
    { name: 'id', label: '客户编号', required: true },
    { name: 'customerName', label: '客户名称', required: true },
    { name: 'phone', label: '电话' },
    { name: 'fax', label: '传真' },
    { name: 'mobile', label: '手机号' },
    { name: 'address', label: '地址' },
    { name: 'postalCode', label: '邮编' },
    { name: 'contactPerson', label: '联系人' },
    { name: 'title', label: '职位' },
    { name: 'communicationMethod', label: '通讯方式' },
    {
      name: 'followStatus',
      label: '跟进状态',
      type: 'select',
      options: [
        { value: 'newCustomer', label: '新客户' },
        { value: 'sampleSending', label: '寄样中' },
        { value: 'negotiating', label: '谈判中' },
        { value: 'wonCustomer', label: '成交客户' },
        { value: 'repeatCustomer', label: '返单客户' },
        { value: 'lostCustomer', label: '流失客户' }
      ]
    }
  ];

  const table = tableWrapper(
    ['客户编号', '客户名称', '电话', '传真', '手机号', '地址', '邮编', '联系人', '职位', '通讯方式', '跟进状态', '操作'],
    rows.map((x) => `
      <tr>
        <td class="col-id">${x.id}</td>
        <td class="col-contact cell-wrap">${x.customerName || '-'}</td>
        <td class="col-phone">${x.phone || '-'}</td>
        <td class="col-fax">${x.fax || '-'}</td>
        <td class="col-mobile">${x.mobile || '-'}</td>
        <td class="col-address cell-wrap">${x.address || '-'}</td>
        <td class="col-postalCode">${x.postalCode || '-'}</td>
        <td class="col-contact">${x.contactPerson || '-'}</td>
        <td class="col-title">${x.title || '-'}</td>
        <td class="col-communication">${x.communicationMethod || '-'}</td>
        <td class="col-follow-status">${customerFollowStatusBadge(x.followStatus)}</td>
        <td class="col-actions">${renderRowActionButtonsHtml(x.id, '客户')}</td>
      </tr>
    `),
    '暂无客户数据',
    moduleToolbar('客户档案列表', `
      <button class="btn-primary" type="button" data-page-create="customers">
        <i class="ph ph-plus"></i>新建客户
      </button>
      <button class="select-btn" type="button" data-page-export="customers">
        <i class="ph ph-download-simple"></i>导出
      </button>
    `),
    { tableClass: 'customer-table' }
  );

  const modal = modalShell(
    'customers',
    editingId ? '编辑客户' : '新建客户',
    '',
    makeForm(fields, initial, { title: '', resetLabel: '取消', cardClass: 'modal-form' })
  );

  contentEl.innerHTML = `${table}${modal}${deleteConfirmShell()}`;
  wireRowActions('customers', 'id');
  contentEl.querySelector('[data-page-create="customers"]')?.addEventListener('click', () => openCreateModal('customers'));
  contentEl.querySelector('[data-page-export="customers"]')?.addEventListener('click', exportCurrent);
  bindModalDismiss();
  bindDeleteConfirm();
  bindForm('customers', 'id');
}

function renderProducts(query) {
  const supplierNoList = productListState.options.supplierNo || [];
  const productCategoryList = productListState.options.productCategory || [];
  const rows = productListState.rows || [];
  const totalRows = Number(productListState.total || 0);
  const totalPages = Math.max(1, Math.ceil(totalRows / PRODUCT_PAGE_SIZE));
  productPage = Math.min(Math.max(productPage, 1), totalPages);
  const initial = rows.find((x) => productId(x) === editingId)
    || store.products.find((x) => productId(x) === editingId)
    || {
    companyNo: `GS-${String(Date.now()).slice(-4)}`,
    oemNo: '',
    vehicleModel: '',
    productName: '',
    productImage: '',
    supplier: '',
    supplierNo: '',
    supplierPrice: '',
    salesPrice: '',
    productSpec: '',
    remarks: '',
    grossWeight: '',
    netWeight: '',
    boxSpec: '',
    stockQty: 0,
    stockThreshold: 0,
    productCategory: '',
    productClassification: '',
    status: 'active',
    updatedAt: MOCK_TODAY
  };

  const filterRow = `
    <div class="purchase-filter-row product-filter-row">
      <div class="purchase-filter-item">
        <label>公司编号</label>
        <input type="text" placeholder="公司编号" data-filter="companyNo" value="${sanitize(productFilters.companyNo)}">
      </div>
      <div class="purchase-filter-item">
        <label>OEM编号</label>
        <input type="text" placeholder="OEM编号" data-filter="oemNo" value="${sanitize(productFilters.oemNo)}">
      </div>
      <div class="purchase-filter-item">
        <label>品名</label>
        <input type="text" placeholder="品名" data-filter="productName" value="${sanitize(productFilters.productName)}">
      </div>
      <div class="purchase-filter-item">
        <label>类目</label>
        ${renderFilterCombo('productCategory', productFilters.productCategory, productCategoryList)}
      </div>
      <div class="purchase-filter-item">
        <label>供应商编号</label>
        ${renderFilterCombo('supplierNo', productFilters.supplierNo, supplierNoList)}
      </div>
    </div>
  `;

  const table = tableWrapper(
    ['序号', '产品类目', '产品归类', '公司编号', 'OEM编号', '品名', '产品图片', '供应商', '供应商价格(¥)', '产品规格', '毛重', '净重', '箱规', '库存', '车型', '操作'],
    rows.map((x, index) => `
      <tr>
        <td>${((productPage - 1) * PRODUCT_PAGE_SIZE) + index + 1}</td>
        <td>${x.productCategory || '-'}</td>
        <td>${x.productClassification || '-'}</td>
        <td>${x.companyNo || '-'}</td>
        <td>${x.oemNo || x.oe || '-'}</td>
        <td>${productName(x)}</td>
        <td>${productImage(x) ? `
          <button class="product-thumb-button" type="button" data-preview-image="${sanitize(productImage(x))}" data-preview-title="${sanitize(productName(x))}">
            <img class="product-thumb" src="${productImage(x)}" alt="${productName(x)}">
          </button>
        ` : '-'}</td>
        <td>${x.supplier || '-'}</td>
        <td>${formatNumberText(x.supplierPrice, '0')}</td>
        <td>${x.productSpec || '-'}</td>
        <td>${formatWeight(x.grossWeight)}</td>
        <td>${formatWeight(x.netWeight)}</td>
        <td>${x.boxSpec || '-'}</td>
        <td>${formatNumberText(x.stockQty, '0')}</td>
        <td><span class="product-vehicle-text" title="${sanitize(x.vehicleModel || x.application || '-')}">${sanitize(x.vehicleModel || x.application || '-')}</span></td>
        <td>${renderRowActionButtonsHtml(productId(x), '产品')}</td>
      </tr>
    `),
    '暂无产品数据',
    moduleToolbar('产品清单', `
      <button class="btn-primary" type="button" data-page-create="products">
        <i class="ph ph-plus"></i>新建产品
      </button>
      <button class="select-btn" type="button" data-page-export="products">
        <i class="ph ph-download-simple"></i>导出
      </button>
    `),
    {
      tableClass: 'product-table',
      footerHtml: renderPagination(productPage, PRODUCT_PAGE_SIZE, totalRows, 'products')
    }
  );

  const modal = modalShell(
    'products',
    editingId ? '编辑产品' : '新建产品',
    '',
    makeProductForm(initial)
  );

  contentEl.innerHTML = `${filterCard('筛选条件', filterRow)}${table}${modal}${imagePreviewModalShell()}${deleteConfirmShell()}`;
  wireRowActions('products', 'id');
  bindProductImagePreview();
  bindPagination('products');
  bindHeaderFilters(productFilters, contentEl);
  bindFilterCombos(contentEl, productFilters);
  bindProductFormMedia();
  contentEl.querySelector('[data-page-create="products"]')?.addEventListener('click', () => openCreateModal('products'));
  contentEl.querySelector('[data-page-export="products"]')?.addEventListener('click', exportCurrent);
  bindModalDismiss();
  bindDeleteConfirm();
  bindForm('products', 'id', ['supplierPrice', 'salesPrice', 'grossWeight', 'netWeight', 'stockQty', 'stockThreshold']);
}

function renderSales(query) {
  const customerOptions = buildCustomerSelectOptions(store.customers);
  const defaultCustomerId = getDefaultSalesCustomerId(store.customers);
  const initial = findRecordForModule('salesOrders', editingId) || {
    orderNo: `SO-${String(Date.now()).slice(-4)}`,
    customerId: defaultCustomerId,
    purchaseNo: '',
    oemNo: '',
    salesQty: 0,
    deliveryDate: '2026-03-08',
    amountRmb: 0,
    paymentTerm: 'T/T',
    status: 'draft',
    remarks: '',
    priceTerm: '',
    leadTime: '',
    shipVia: '',
    destination: '',
    buyer: '',
    seller: '',
    shipToCompany: '',
    shipToContact: '',
    shipToAddress: '',
    shipToCityZip: '',
    shipToCountry: '',
    shipToTelephone: '',
    shipToEmail: '',
    issuedByCompany: '',
    issuedByContact: '',
    issuedByAddress: '',
    issuedByCityZip: '',
    issuedByCountry: '',
    issuedByTelephone: '',
    issuedByEmail: '',
    bankBeneficiary: '',
    bankName: '',
    bankAccount: '',
    bankLinkedPo: '',
    bankCustomerId: '',
    bankCharge: '',
    itemNo: '',
    facNo: '',
    itemName: '',
    itemPic: '',
    oeNo: '',
    itemCurrency: 'RMB',
    itemExchangeRate: '',
    itemQty: 0,
    exFactoryPrice: 0,
    totalAmountRmb: 0
  };

  const rows = salesListState.rows || [];
  const totalRows = Number(salesListState.total || 0);

  const filterRow = `
    <div class="purchase-filter-row">
      <div class="purchase-filter-item">
        <label>销售订单</label>
        <input type="text" placeholder="销售订单" data-filter="orderNo" value="${sanitize(salesFilters.orderNo)}">
      </div>
      <div class="purchase-filter-item">
        <label>采购单号</label>
        <input type="text" placeholder="采购单号" data-filter="purchaseNo" value="${sanitize(salesFilters.purchaseNo)}">
      </div>
      <div class="purchase-filter-item">
        <label>客户编号</label>
        <input type="text" placeholder="客户编号" data-filter="customerId" value="${sanitize(salesFilters.customerId)}">
      </div>
    </div>
  `;

  if (headerFiltersEl) {
    headerFiltersEl.innerHTML = '';
  }

  const filterPanel = filterCard('筛选条件', filterRow);

  const table = tableWrapper(
    ['销售订单', '采购单号', '客户编号', '操作'],
    rows.map((x) => {
      const purchaseNo = x.purchaseNo || (x.linkedPurchaseNos || []).join(', ') || '-';

      return `
        <tr>
          <td><button class="link-button order-link-button" type="button" data-view-order="${x.orderNo}">${displayText(x.orderNo)}</button></td>
          <td>${displayText(purchaseNo)}</td>
          <td>${displayText(x.customerId || '-')}</td>
          <td>${renderRowActionButtonsHtml(x.orderNo, '销售订单')}</td>
        </tr>
      `;
    }),
    '暂无销售订单',
    `
      <div class="toolbar toolbar-between sales-list-toolbar">
        <div class="toolbar-block">
          <div class="card-title toolbar-title">销售订单列表</div>
        </div>
        <div class="toolbar-inline-actions">
          <button class="btn-primary" type="button" data-sales-create>
            <i class="ph ph-plus"></i>新建销售单
          </button>
          <button class="select-btn" type="button" data-sales-export>
            <i class="ph ph-download-simple"></i>导出
          </button>
        </div>
      </div>
    `,
    {
      tableClass: 'sales-table',
      footerHtml: renderPagination(salesPage, SALES_PAGE_SIZE, totalRows, 'salesOrders')
    }
  );

  const modal = modalShell(
    'salesOrders',
    editingId ? '编辑销售订单' : '新建销售订单',
    '',
    `<div class="modal-form sales-order-dialog">
      <form id="module-form" class="sales-order-editor">
        ${salesEditorBody(initial, customerOptions)}
      </form>
    </div>`
  );

  const detailOrder = findRecordForModule('salesOrders', detailId);
  const detailModal = salesDetailModalShell(detailOrder);

  contentEl.innerHTML = `${filterPanel}${table}${modal}${detailModal}${deleteConfirmShell()}`;
  contentEl.querySelector('[data-sales-create]')?.addEventListener('click', () => openCreateModal('salesOrders'));
  contentEl.querySelector('[data-sales-export]')?.addEventListener('click', exportCurrent);
  wireRowActions('salesOrders', 'orderNo');
  bindSalesDetail();
  bindPagination('salesOrders');
  bindHeaderFilters(salesFilters, contentEl);
  bindDetailSaves();
  bindModalDismiss();
  bindDeleteConfirm();
  bindForm('salesOrders', 'orderNo', ['amountRmb', 'salesQty', 'itemNo', 'itemQty', 'itemExchangeRate', 'exFactoryPrice', 'totalAmountRmb']);
}

function renderPurchase(query) {
  const initial = findRecordForModule('purchaseOrders', editingId) || {
    poNo: `PO-${String(Date.now()).slice(-4)}`,
    linkedSalesNo: '',
    salesNo: '',
    customerNo: '',
    oemNo: '',
    supplier: '',
    contractDate: '2026-03-08',
    deliveryDate: '2026-03-08',
    qty: 0,
    purchaseQty: 0,
    unitPrice: 0,
    totalAmount: 0,
    freight: 0,
    packaging: '',
    shippingMark: '',
    remarks: '',
    state: 'draft'
  };

  const rows = purchaseListState.rows || [];
  const totalRows = Number(purchaseListState.total || 0);

  const filterRow = `
    <div class="purchase-filter-row">
      <div class="purchase-filter-item">
        <label>采购单号</label>
        <input type="text" placeholder="采购单号" data-filter="poNo" value="${sanitize(purchaseFilters.poNo)}">
      </div>
      <div class="purchase-filter-item">
        <label>销售单号</label>
        <input type="text" placeholder="销售单号" data-filter="salesNo" value="${sanitize(purchaseFilters.salesNo)}">
      </div>
      <div class="purchase-filter-item">
        <label>OEM编号</label>
        <input type="text" placeholder="OEM编号" data-filter="oemNo" value="${sanitize(purchaseFilters.oemNo)}">
      </div>
    </div>
  `;

  const table = tableWrapper(
    ['采购单号', '销售单号', '客户编号', 'OEM编号', '采购数量', '采购单价', '采购总金额', '订立日期', '交货日期', '包装要求', '备注', '运费', '操作'],
    rows.map((x) => {
      const salesNo = x.salesNo || x.linkedSalesNo || '-';
      const customerNo = x.customerNo || '-';
      const oemNo = x.oemNo || '-';
      const purchaseQty = x.purchaseQty ?? x.qty ?? 0;
      const unitPrice = x.unitPrice ?? '';
      const totalAmount = x.totalAmount ?? ((Number(purchaseQty) || 0) * (Number(unitPrice) || 0));
      const contractDate = x.contractDate || '-';
      const deliveryDate = x.deliveryDate || '-';
      const packaging = x.packaging || '-';
      const remarks = x.remarks || '-';
      const freightCost = x.freight ?? x.freightCost ?? x.shippingFee ?? x.shippingCost ?? '';

      return `
        <tr>
          <td><button class="link-button order-link-button" type="button" data-view-purchase="${displayText(x.poNo)}">${displayText(x.poNo)}</button></td>
          <td>${displayText(salesNo)}</td>
          <td>${displayText(customerNo)}</td>
          <td>${displayText(oemNo)}</td>
          <td>${displayText(formatNumberText(purchaseQty))}</td>
          <td>${displayText(formatNumberText(unitPrice))}</td>
          <td>${displayText(formatNumberText(totalAmount))}</td>
          <td>${displayText(contractDate)}</td>
          <td>${displayText(deliveryDate)}</td>
          <td>${displayText(packaging)}</td>
          <td>${displayText(remarks)}</td>
          <td>${displayText(formatCurrencyText(freightCost))}</td>
          <td>${renderRowActionButtonsHtml(x.poNo, '采购订单')}</td>
        </tr>
      `;
    }),
    '暂无采购订单',
    moduleToolbar('采购订单列表', `
      <button class="btn-primary" type="button" data-page-create="purchaseOrders">
        <i class="ph ph-plus"></i>新建采购单
      </button>
      <button class="select-btn" type="button" data-page-export="purchaseOrders">
        <i class="ph ph-download-simple"></i>导出
      </button>
    `),
    {
      tableClass: 'purchase-table',
      footerHtml: renderPagination(purchasePage, PURCHASE_PAGE_SIZE, totalRows, 'purchaseOrders')
    }
  );

  const modal = modalShell(
    'purchaseOrders',
    editingId ? '编辑采购订单' : '新建采购订单',
    '',
    `<div class="modal-form purchase-order-dialog">
      <form id="module-form" class="purchase-order-editor">
        ${(() => {
          const purchaseItems = purchaseOrderItemsFromOrder(initial);
          const purchaseTotalQty = purchaseItems.reduce((sum, item) => sum + Number(item.qty || 0), 0);
          const purchaseTotalAmount = purchaseItems.reduce((sum, item) => sum + Number(item.totalAmount || computePurchaseOrderItemAmount(item) || 0), 0);
          return `
        <div class="purchase-contract">
          <div class="purchase-contract-info-grid">
            <section class="purchase-contract-panel">
              <div class="purchase-contract-panel-title">合同信息</div>
              <div class="purchase-contract-panel-body">
                ${renderPurchaseContractFieldGroup(initial, PURCHASE_CONTRACT_FIELDS, (label, config, record) => purchaseEditorField(label, config, record))}
              </div>
            </section>
          </div>

          <div class="purchase-contract-table-block">
            <table class="purchase-contract-table">
              ${renderPurchaseContractTableColgroup()}
              ${renderPurchaseContractTableHead()}
              <tbody data-purchase-items-body>
                ${renderPurchaseOrderEditorRows(purchaseItems)}
              </tbody>
              <tbody>
                <tr class="purchase-contract-total-row">
                  <td colspan="5">总计</td>
                  <td data-purchase-items-total-qty>${displayText(formatNumberText(purchaseTotalQty || 0))}</td>
                  <td></td>
                  <td data-purchase-items-total-amount>${displayText(formatCurrencyText(purchaseTotalAmount || 0))}</td>
                  <td colspan="3"></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="purchase-contract-footer">
            <section class="purchase-contract-mark-panel">
              <div class="purchase-contract-panel-title">运输标记</div>
              <div class="purchase-contract-mark-body">
                <div class="purchase-contract-mark-preview">
                  <div class="purchase-contract-mark-label">正唛</div>
                  <div class="purchase-contract-mark-value">
                    <textarea class="purchase-editor-mark-input" name="shippingMark" rows="5">${sanitize(initial.shippingMark ?? '')}</textarea>
                  </div>
                </div>
                <div class="purchase-contract-mark-meta">
                  ${renderPurchaseContractFieldGroup(initial, PURCHASE_MARK_FIELDS, (label, config, record) => purchaseEditorField(label, config, record))}
                </div>
              </div>
            </section>
          </div>

          ${renderPurchasePartyTable(initial, renderPurchasePartyEditorCell)}

          <div class="detail-actions purchase-order-actions">
            <button class="btn-primary" type="submit">保存</button>
            <button class="btn-secondary" type="button" id="form-reset">取消</button>
          </div>
        </div>
          `;
        })()}
      </form>
    </div>`
  );

  const detailOrder = findRecordForModule('purchaseOrders', detailId);
  const detailModal = purchaseDetailModalShell(detailOrder);

  contentEl.innerHTML = `${filterCard('筛选条件', filterRow)}${table}${modal}${detailModal}${deleteConfirmShell()}`;
  wireRowActions('purchaseOrders', 'poNo');
  bindPurchaseDetail();
  bindPagination('purchaseOrders');
  bindHeaderFilters(purchaseFilters, contentEl);
  contentEl.querySelector('[data-page-create="purchaseOrders"]')?.addEventListener('click', () => openCreateModal('purchaseOrders'));
  contentEl.querySelector('[data-page-export="purchaseOrders"]')?.addEventListener('click', exportCurrent);
  bindDetailSaves();
  bindModalDismiss();
  bindDeleteConfirm();
  bindForm('purchaseOrders', 'poNo', ['qty', 'purchaseQty', 'unitPrice', 'totalAmount', 'freight']);
}

function renderShipment(query) {
  const rows = shipmentListState.rows || [];
  const totalRows = Number(shipmentListState.total || 0);
  const initial = findRecordForModule('shipments', editingId) || {
    shipmentNo: `SH-${String(Date.now()).slice(-4)}`,
    salesNo: '',
    purchaseNo: '',
    shipmentDate: '2026-03-08',
    deliveryDate: '2026-03-08',
    logisticsCompany: '',
    trackingNo: '',
    remarks: '',
    oem: '',
    des: '',
    qty: 0,
    pcsPerCtn: 0,
    ctns: 0,
    length: 0,
    width: 0,
    height: 0,
    nwPerCtn: 0,
    gwPerCtn: 0,
    nwTotal: 0,
    gwTotal: 0,
    cbm: 0
  };

  const table = tableWrapper(
    ['发货单号', '销售单', '采购单', '交付日', '物流公司', 'Tracking', '操作'],
    rows.map((x) => {
      const salesCell = x.salesNo
        ? `<button class="link-button order-link-button" type="button" data-view-shipment-sales="${displayText(x.salesNo)}">${displayText(x.salesNo)}</button>`
        : '-';
      const purchaseCell = x.purchaseNo
        ? `<button class="link-button order-link-button" type="button" data-view-shipment-purchase="${displayText(x.purchaseNo)}">${displayText(x.purchaseNo)}</button>`
        : '-';

      return `
        <tr>
          <td>${displayText(x.shipmentNo)}</td>
          <td>${salesCell}</td>
          <td>${purchaseCell}</td>
          <td>${displayText(x.deliveryDate)}</td>
          <td>${displayText(x.logisticsCompany || '-')}</td>
          <td>${displayText(x.trackingNo || '-')}</td>
          <td>${renderRowActionButtonsHtml(x.shipmentNo, '发货单')}</td>
        </tr>
      `;
    }),
    '暂无发货记录',
    moduleToolbar('发货执行列表', `
      <button class="btn-primary" type="button" data-page-create="shipments">
        <i class="ph ph-plus"></i>新建发货单
      </button>
      <button class="select-btn" type="button" data-page-export="shipments">
        <i class="ph ph-download-simple"></i>导出
      </button>
    `),
    {
      tableClass: 'shipment-table',
      footerHtml: renderPagination(shipmentPage, SHIPMENT_PAGE_SIZE, totalRows, 'shipments')
    }
  );

  const modal = modalShell(
    'shipments',
    editingId ? '编辑发货单' : '新建发货单',
    '',
    `<div class="modal-form">
      <form id="module-form" class="form-sectioned">
        <div class="form-section-title">发货信息</div>
        <div class="form-grid">
          ${makeFieldGroup([
            { name: 'shipmentNo', label: '发货单号', required: true },
            { name: 'salesNo', label: '关联销售单号' },
            { name: 'purchaseNo', label: '关联采购单号' },
            { name: 'shipmentDate', label: '发货日期', type: 'date' },
            { name: 'deliveryDate', label: '交付日期', type: 'date' },
            { name: 'logisticsCompany', label: '物流公司' },
            { name: 'trackingNo', label: 'Tracking No.', full: true }
          ], initial)}
        </div>
        <div class="form-section-title">其他</div>
        <div class="form-grid">
          ${makeFieldGroup([
            { name: 'remarks', label: '备注', type: 'textarea', full: true }
          ], initial)}
        </div>
        <div class="stack form-actions" style="margin-top:6px;">
          <button class="btn-primary" type="submit">保存</button>
          <button class="btn-secondary" type="button" id="form-reset">取消</button>
        </div>
      </form>
    </div>`
  );

  const shipmentSalesOrder = findRecordForModule('salesOrders', detailId);
  const shipmentPurchaseOrder = findRecordForModule('purchaseOrders', detailId);
  const detailModal = salesDetailModalShell(shipmentSalesOrder) + purchaseDetailModalShell(shipmentPurchaseOrder);

  contentEl.innerHTML = `${table}${modal}${detailModal}${deleteConfirmShell()}`;
  wireRowActions('shipments', 'shipmentNo');
  bindShipmentOrderViews();
  bindPagination('shipments');
  contentEl.querySelector('[data-page-create="shipments"]')?.addEventListener('click', () => openCreateModal('shipments'));
  contentEl.querySelector('[data-page-export="shipments"]')?.addEventListener('click', exportCurrent);
  bindModalDismiss();
  bindDeleteConfirm();
  bindForm('shipments', 'shipmentNo', ['qty', 'pcsPerCtn', 'ctns', 'length', 'width', 'height', 'nwPerCtn', 'gwPerCtn', 'nwTotal', 'gwTotal', 'cbm']);
}

function renderFinance(query) {
  const rows = store.financeEntries.filter((x) => {
    if (financeFilters.type && x.type !== financeFilters.type) return false;
    if (financeFilters.method && x.method !== financeFilters.method) return false;
    const orderNo = x.orderNo || (isIncomeType(x.type)
      ? (x.linkedSalesNo || '')
      : (isExpenseType(x.type) ? (x.linkedPurchaseNo || '') : (x.linkedSalesNo || x.linkedPurchaseNo || '')));
    const keyword = financeFilters.keyword || query;
    return matchFilter(`${x.id}${x.type}${orderNo}${x.amount}${x.currency}${x.method}${x.notes}`, keyword);
  });
  const initial = store.financeEntries.find((x) => x.id === editingId) || {
    id: `F${String(Date.now()).slice(-4)}`,
    type: 'income',
    linkedSalesNo: '',
    linkedPurchaseNo: '',
    amount: 0,
    currency: 'RMB',
    exchangeRate: '',
    date: '2026-03-08',
    method: '银行',
    notes: ''
  };
  initial.orderNo = initial.orderNo || (isIncomeType(initial.type)
    ? initial.linkedSalesNo
    : (isExpenseType(initial.type) ? initial.linkedPurchaseNo : (initial.linkedSalesNo || initial.linkedPurchaseNo || '')));

  const income = rows.filter((x) => isIncomeType(x.type)).reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const expense = rows.filter((x) => isExpenseType(x.type)).reduce((sum, x) => sum + Number(x.amount || 0), 0);

  const filterRow = `
    <div class="purchase-filter-row finance-filter-row">
      <div class="purchase-filter-item">
        <label>类型</label>
        ${renderFilterCombo('type', financeFilters.type, [
          { value: 'income', label: '货款' },
          { value: 'expense', label: '物流费' }
        ])}
      </div>
      <div class="purchase-filter-item">
        <label>方式</label>
        ${renderFilterCombo('method', financeFilters.method, ['银行', '微信支付', '支付宝', 'xtransfer'])}
      </div>
      <div class="purchase-filter-item">
        <label>搜索</label>
        <input type="text" placeholder="单号/备注" data-filter="keyword" value="${sanitize(financeFilters.keyword)}">
      </div>
    </div>
  `;

  const table = tableWrapper(
    ['流水ID', '类型', '对应单号', '金额', '币种', '汇率', '日期', '方式', '备注', '操作'],
    rows.map((x) => {
      const orderNo = x.orderNo || (isIncomeType(x.type)
        ? (x.linkedSalesNo || '-')
        : (isExpenseType(x.type) ? (x.linkedPurchaseNo || '-') : (x.linkedSalesNo || x.linkedPurchaseNo || '-')));
      return `<tr><td>${x.id}</td><td>${displayText(displayFinanceType(x.type))}</td><td>${orderNo}</td><td>${x.amount}</td><td>${x.currency || '-'}</td><td>${x.exchangeRate || '-'}</td><td>${x.date}</td><td>${x.method}</td><td>${x.notes || '-'}</td><td>${renderRowActionButtonsHtml(x.id, '流水')}</td></tr>`;
    }),
    '暂无财务记录',
    moduleToolbar('财务流水列表', `
      <button class="btn-primary" type="button" data-page-create="financeEntries">
        <i class="ph ph-plus"></i>新建流水
      </button>
      <button class="select-btn" type="button" data-page-export="financeEntries">
        <i class="ph ph-download-simple"></i>导出
      </button>
    `),
    { tableClass: 'finance-table' }
  );

  const modal = modalShell(
    'financeEntries',
    editingId ? '编辑财务流水' : '新建财务流水',
    '',
    makeForm([
      { name: 'id', label: '流水ID', required: true },
      { name: 'type', label: '类型', type: 'select', options: [
        { value: 'income', label: '货款' },
        { value: 'expense', label: '物流费' }
      ] },
      { name: 'orderNo', label: '单号' },
      { name: 'amount', label: '金额', type: 'number' },
      { name: 'currency', label: '币种', type: 'select', options: ['RMB', 'USD'] },
      { name: 'exchangeRate', label: '汇率', type: 'number' },
      { name: 'date', label: '日期', type: 'date' },
      { name: 'method', label: '方式', type: 'select', options: ['银行', '微信支付', '支付宝', 'xtransfer'] },
      { name: 'notes', label: '备注', type: 'textarea', full: true }
    ], initial, { title: '', resetLabel: '', cardClass: 'modal-form' })
  );

  contentEl.innerHTML = `${filterCard('筛选条件', filterRow)}${table}${modal}${deleteConfirmShell()}`;
  wireRowActions('financeEntries', 'id');
  bindHeaderFilters(financeFilters, contentEl);
  contentEl.querySelector('[data-page-create="financeEntries"]')?.addEventListener('click', () => openCreateModal('financeEntries'));
  contentEl.querySelector('[data-page-export="financeEntries"]')?.addEventListener('click', exportCurrent);
  bindModalDismiss();
  bindDeleteConfirm();
  bindForm('financeEntries', 'id', ['amount', 'exchangeRate']);
}

function renderModule() {
  renderNav();
  if (!storeReady) {
    renderLoadingState(bootstrapError || '正在加载真实后端数据...');
    return;
  }
  renderKpis();

  const current = moduleDefs.find((m) => m.key === currentModule);
  breadcrumbEl.innerHTML = `<span>CRM</span> <span class="breadcrumb-sep">/</span> <span class="active">${current?.label || ''}</span>`;

  if (headerFiltersEl) headerFiltersEl.innerHTML = '';

  const query = '';
  if (headerCreateBtn) headerCreateBtn.style.display = 'none';
  if (exportBtn) exportBtn.style.display = 'none';

  if (currentModule === 'dashboard') return renderDashboard();
  if (currentModule === 'suppliers') return renderSuppliers(query);
  if (currentModule === 'customers') return renderCustomers(query);
  if (currentModule === 'products') return renderProducts(query);
  if (currentModule === 'salesOrders') return renderSales(query);
  if (currentModule === 'purchaseOrders') return renderPurchase(query);
  if (currentModule === 'shipments') return renderShipment(query);
  if (currentModule === 'financeEntries') return renderFinance(query);
}

headerCreateBtn?.addEventListener('click', () => {
  if (!headerCreateDefs[currentModule]) return;
  openCreateModal(currentModule);
});

async function switchModule(moduleKey) {
  currentModule = moduleKey;
  editingId = null;
  detailId = null;
  dialogModule = null;
  pendingDelete = null;
  renderLoadingState(`正在加载${headerCreateDefs[moduleKey] ? moduleDefs.find((item) => item.key === moduleKey)?.label || '' : moduleDefs.find((item) => item.key === moduleKey)?.label || ''}数据...`);
  try {
    await ensureModuleData(moduleKey, { continueOnError: true });
    if (moduleKey === 'suppliers') {
      await ensureSupplierModuleData();
    }
    if (moduleKey === 'products') {
      await ensureProductModuleData();
    }
    if (moduleKey === 'salesOrders') {
      await ensureSalesModuleData();
    }
    if (moduleKey === 'purchaseOrders') {
      await ensurePurchaseModuleData();
    }
    if (moduleKey === 'shipments') {
      await ensureShipmentModuleData();
    }
    renderModule();
  } catch (error) {
    bootstrapError = error instanceof Error ? error.message : String(error);
    renderBootstrapError(bootstrapError);
  }
}

navItems.forEach((item) => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    if (item.dataset.module === currentModule && storeReady) return;
    void switchModule(item.dataset.module);
  });
});

exportBtn?.addEventListener('click', () => {
  void exportCurrent();
});

bindSidebarToggle();

async function bootstrapApp() {
  renderLoadingState();
  try {
    await ensureModuleData(currentModule, { continueOnError: true });
    renderModule();
  } catch (error) {
    bootstrapError = error instanceof Error ? error.message : String(error);
    renderBootstrapError(bootstrapError);
  }
}

void bootstrapApp();
