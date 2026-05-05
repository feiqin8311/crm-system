# Dashboard Load Optimization Design

**Context**

当前首页会依赖 `store.customers`、`store.products`、`store.salesOrders`、`store.purchaseOrders`、`store.shipments`、`store.financeEntries` 的全量数据来渲染 KPI、图表和风险列表。应用启动和切换到首页时，会触发多张表的整表拉取，导致首次加载慢、外网分享场景更明显。

**Goal**

将首页改为只依赖专用汇总接口 `/api/v1/dashboard/summary`，不再为了首页展示去预加载多张业务表的完整数据。

## Scope

- 后端新增可复用的 dashboard 汇总计算逻辑
- `/api/v1/dashboard/summary` 返回首页所需的完整汇总数据
- 前端首页改为按需拉取 dashboard summary
- 首页 KPI、图表、交付关注、库存风险全部改为使用 summary 数据
- 移除 dashboard 模块对全量资源预加载/后台预取的依赖

## Non-Goals

- 暂不重做销售单、采购单、发货页的分页模式
- 暂不引入登录鉴权
- 暂不处理图片缩略图链路

## Design

### Backend

新增 `backend/src/services/dashboard-summary.ts`，把首页展示所需的聚合逻辑做成纯函数：
- 统计 totals
- 生成 finance trend（近 7 日收入/支出）
- 生成 delivery trend（近 7 日销售/采购/发货排期）
- 生成 flow rows（未来 7 日最需要关注的 6 条记录）
- 生成 low stock rows（库存不足的前 6 条）
- 生成首页 KPI 和 health metrics

`DashboardService.summary()` 只查询必要字段，再调用纯函数组装返回。

### Frontend

新增 dashboard summary 状态，不再从 `store.*` 拼首页数据。

首页进入时：
- 只请求 `/dashboard/summary`
- 直接渲染 KPI 和首页主体
- 不再因为首页而加载 customers / products / orders / finance 的整表数据

业务页仍保持当前行为，避免本轮范围扩散。

## Risks

- 前端首页仍引用旧 `store` 字段会导致空白或报错，需要统一切换
- dashboard summary 返回结构变化后，KPI/图表/表格都要同步改
- 如果测试只覆盖 happy path，容易遗漏空数据场景

## Verification

- 后端纯函数测试：验证 totals、flowRows、lowStockRows、trend、health metrics
- 前端纯函数测试：验证 summary 数据转 KPI
- 前端 build 通过
- 后端 build 通过
