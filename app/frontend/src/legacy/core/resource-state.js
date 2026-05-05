export function createEmptyStore() {
  return {
    suppliers: [],
    customers: [],
    products: [],
    salesOrders: [],
    purchaseOrders: [],
    shipments: [],
    financeEntries: []
  };
}

function createListState() {
  return {
    rows: [],
    total: 0,
    loaded: false,
    loading: false
  };
}

export function createLegacyResourceState(buildDashboardViewModel) {
  return {
    store: createEmptyStore(),
    storeReady: false,
    storeLoading: false,
    bootstrapError: '',
    loadedResources: new Set(),
    loadingResources: new Map(),
    productListState: {
      ...createListState(),
      optionsLoaded: false,
      options: {
        productCategory: [],
        supplierNo: []
      }
    },
    supplierListState: createListState(),
    salesListState: createListState(),
    purchaseListState: createListState(),
    shipmentListState: createListState(),
    dashboardState: {
      summary: buildDashboardViewModel(null),
      loaded: false,
      loading: false
    },
    detailRecordCache: {
      salesOrders: new Map(),
      purchaseOrders: new Map(),
      shipments: new Map()
    }
  };
}

export function listStateForModule(moduleKey, state) {
  if (moduleKey === 'salesOrders') return state.salesListState;
  if (moduleKey === 'purchaseOrders') return state.purchaseListState;
  if (moduleKey === 'shipments') return state.shipmentListState;
  return null;
}

export function currentRowsForModule(moduleKey, state) {
  const listState = listStateForModule(moduleKey, state);
  if (listState) return listState.rows || [];
  return state.store[moduleKey] || [];
}
