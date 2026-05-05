export const MODULE_RESOURCE_PLAN = {
  dashboard: {
    immediate: [],
    background: []
  },
  customers: {
    immediate: ['customers'],
    background: []
  },
  suppliers: {
    immediate: ['suppliers'],
    background: []
  },
  products: {
    immediate: [],
    background: []
  },
  salesOrders: {
    immediate: ['customers'],
    background: []
  },
  purchaseOrders: {
    immediate: [],
    background: []
  },
  shipments: {
    immediate: [],
    background: []
  },
  financeEntries: {
    immediate: ['financeEntries'],
    background: []
  }
};

function unique(values) {
  return [...new Set(values)];
}

export function getModuleResourcePlan(moduleKey) {
  const plan = MODULE_RESOURCE_PLAN[moduleKey] || { immediate: [], background: [] };
  return {
    immediate: unique(plan.immediate),
    background: unique(plan.background)
  };
}
