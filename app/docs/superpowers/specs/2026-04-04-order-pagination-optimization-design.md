# Order Pagination Optimization Design

**Context**

产品页和供应商页已经改成后端分页，但销售订单、采购订单、发货页仍然依赖 `ensureResourceLoaded()` 整表拉取，再在前端做过滤。数据继续增长后，这三页会继续拖慢首屏和模块切换。

**Goal**

把销售订单、采购订单、发货页也切到真正的后端分页/筛选，并保留现有的新建、编辑、详情、删除、导出交互。

## Scope

- 销售订单列表改为后端分页与后端筛选
- 采购订单列表改为后端分页与后端筛选
- 发货列表改为后端分页
- 切换模块时不再整表预加载 salesOrders / purchaseOrders / shipments
- 详情/编辑支持从当前页数据或按 ID 拉取单条记录

## Non-Goals

- 暂不重构订单表单结构
- 暂不新增订单高级筛选器
- 暂不改后端资源接口协议

## Approach

### Frontend state

为 sales / purchase / shipment 新增独立 list state：
- `rows`
- `total`
- `loaded`
- `loading`

并各自维护分页页码和 page size。

### Query building

新增订单列表参数 helper：
- sales: `orderNoLike`, `purchaseNoLike`, `customerIdLike`
- purchase: `poNoLike`, `linkedSalesNoLike`, `oemNoLike`
- shipment: 先保留无筛选，只做分页和默认排序

### Detail/edit compatibility

新增按模块查找记录的方法，优先取：
1. 当前页 rows
2. 详情缓存
3. 必要时调用 `/api/v1/:resource/:id`

避免为了打开详情或编辑弹窗重新整表拉取。

### Module resource plan

- `salesOrders` 只预加载 `customers`
- `purchaseOrders` 不预加载整表业务数据
- `shipments` 不再预加载 sales/purchase 整表

## Verification

- 订单列表参数测试通过
- 模块资源计划测试通过
- 前端构建通过
- 后端构建通过
