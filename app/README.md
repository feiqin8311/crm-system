# CRM System

面向汽配外贸业务的轻量 CRM/订单管理系统。项目包含客户、供应商、产品、销售订单、采购订单、发货、财务流水、仪表盘统计、图片上传、CSV/JSON 导出和 Excel 数据导入脚本。

当前开发阶段推荐本机直接运行前后端，Docker 只作为可选的基础设施或生产部署方式。

## 技术栈

- 前端：React 18、Vite、CSS、Tailwind 工具链，入口为 `frontend/src/legacy-app.js`
- 后端：NestJS 10、TypeScript、Prisma
- 数据库：PostgreSQL
- 文件存储：后端将 `data/` 目录作为 `/static` 静态资源提供
- 数据导入：Python 脚本读取客户、供应商、产品 Excel 文件
- 生产入口：`frontend/share-server.mjs` 可提供静态页面、登录保护和 API 代理

## 项目结构

```text
app/
  frontend/                 Vite 前端应用
    src/
      legacy-app.js         当前主要业务 UI 和页面逻辑
      styles.css            当前主要业务样式
      legacy/               可复用的资源适配、筛选、列表、按钮等模块
      components/           新版 dashboard/login/ui 组件
      main.jsx              前端入口
    share-server.mjs        生产静态服务和反向代理入口
    share-auth.mjs          共享登录鉴权逻辑
  backend/                  NestJS 后端应用
    src/controllers/        API 控制器
    src/services/           业务服务和资源 CRUD/导出
    prisma/schema.prisma    数据库模型定义
    prisma/seed.ts          种子数据
    scripts/                Excel 导入和图片提取脚本
  data/                     上传图片、导入数据和抽取图片资源
  docker-compose.yml        开发用 PostgreSQL/MinIO 基础设施
  docker-compose.prod.yml   可选生产 Docker 部署
  memory/crm-system.md      项目长期记忆和约定
```

## 本机开发部署

### 1. 准备依赖

需要本机已有：

- Node.js 18+
- npm
- PostgreSQL
- 可选：Python/conda，用于 Excel 导入脚本

如果本机没有 PostgreSQL，也可以只用 Docker 启动数据库：

```bash
cd app
docker compose up -d postgres
```

### 2. 配置后端环境

```bash
cd app/backend
npm install
cp .env.example .env
```

编辑 `app/backend/.env`，核心配置：

```env
DATABASE_URL="postgresql://crm_user:change-me@localhost:5432/crm?schema=public"
APP_PORT=7241
APP_CORS_ORIGIN=http://localhost:6137,http://127.0.0.1:6137
```

### 3. 初始化数据库

```bash
cd app/backend
npx prisma generate
npx prisma migrate dev --name init
npm run db:seed
```

### 4. 启动后端

```bash
cd app/backend
npm run dev
```

后端地址：

```text
http://127.0.0.1:7241/api/v1
```

健康检查：

```bash
curl http://127.0.0.1:7241/api/v1/health
```

### 5. 启动前端

```bash
cd app/frontend
npm install
npm run dev
```

前端地址：

```text
http://127.0.0.1:6137
```

### 6. 构建检查

```bash
cd app/frontend
npm run build

cd ../backend
npm run build
```

## 核心业务模块

- 总览：展示客户、供应商、产品、订单、发货、财务相关统计和趋势。
- 供应商管理：维护供应商编号、名称、联系人、联系方式、地址、网站、邮箱、备注。
- 客户管理：维护客户编号、客户名称、联系方式、地址、联系人、跟进状态。
- 产品清单：维护公司编号、OEM 编号、产品名称、供应商、价格、规格、重量、库存、图片。
- 销售订单：维护销售合同信息、收货方、签发方、销售明细、银行信息和其他条款。
- 采购订单：维护采购合同信息、采购明细、运输标记、买卖双方信息。
- 发货管理：关联销售单和采购单，记录物流、Tracking、数量、箱数、重量、体积。
- 财务流水：记录收入/支出、关联销售单或采购单、金额、币种、汇率、日期、支付方式。

## 业务关系

```text
Customer 1 - N SalesOrder
SalesOrder 1 - N SalesOrderItem
SalesOrder 1 - N PurchaseOrder
PurchaseOrder 1 - N PurchaseOrderItem
SalesOrder 1 - N Shipment
PurchaseOrder 1 - N Shipment
Shipment 1 - N ShipmentItem
SalesOrder 1 - N FinanceEntry
PurchaseOrder 1 - N FinanceEntry
```

业务流程通常是：

1. 维护客户、供应商和产品基础资料。
2. 创建销售订单，选择客户和产品，形成销售明细。
3. 根据销售订单创建或关联采购订单，记录供应商采购明细。
4. 创建发货单，关联销售订单和采购订单，跟踪物流执行。
5. 录入财务流水，将收入关联销售订单，将支出关联采购订单。
6. 仪表盘按订单、交付、财务和基础资料汇总统计。

## 数据库表结构

数据库模型定义在 `backend/prisma/schema.prisma`。实体命名使用 Prisma model，实际表名通过 `@@map` 映射到数据库表。

### 客户 `Customer`

实际表：`dim_crm_customer`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 客户编号，主键 |
| `customerName` | 客户名称 |
| `phone` / `fax` / `mobile` | 联系电话 |
| `address` / `postalCode` | 地址和邮编 |
| `contactPerson` / `title` | 联系人和职位 |
| `communicationMethod` | 通讯方式 |
| `followStatus` | 跟进状态 |
| `createdAt` / `updatedAt` / `deletedAt` | 创建、更新、软删除时间 |

关系：一个客户可以有多个销售订单。

### 供应商 `Supplier`

实际表：`dim_crm_supplier`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `supplierNo` | 供应商编号，主键 |
| `supplierName` | 供应商名称 |
| `contactPerson` / `title` | 联系人和职务 |
| `mobile` / `phone` / `fax` | 联系方式 |
| `address` / `website` / `email` | 地址、网站、邮箱 |
| `qq` / `wechat` | 即时通讯 |
| `remarks` | 备注 |
| `deletedAt` | 软删除时间 |

### 产品 `Product`

实际表：`dim_crm_product`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 产品主键 |
| `companyNo` | 公司编号 |
| `oemNo` | OEM 编号 |
| `vehicleModel` | 车型 |
| `productName` | 产品名称 |
| `productImage` | 产品图片路径 |
| `supplier` / `supplierNo` | 供应商名称和编号 |
| `supplierPrice` / `salesPrice` | 供应商价格和销售价格 |
| `productSpec` | 产品规格 |
| `productCategory` / `productClassification` | 产品类目和归类 |
| `grossWeight` / `netWeight` | 毛重和净重 |
| `boxSpec` | 箱规 |
| `stockQty` / `stockThreshold` | 库存和库存预警值 |
| `status` | 产品状态 |

约束：`companyNo + oemNo` 唯一。

### 销售订单 `SalesOrder`

实际表：`fact_crm_sales_order`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `orderNo` | 销售订单号，主键 |
| `customerId` | 客户编号，关联 `Customer.id` |
| `purchaseNo` | 旧版采购单号字段 |
| `oemNo` | OEM 编号 |
| `salesQty` | 销售数量 |
| `deliveryDate` | 交货日期 |
| `amountRmb` | RMB 金额 |
| `paymentTerm` | 付款条件 |
| `status` | 订单状态 |
| `shipTo*` | 收货方信息 |
| `issuedBy*` | 签发方信息 |
| `bank*` | 银行信息 |
| `priceTerm` / `leadTime` / `shipVia` / `destination` | 其他条款 |
| `buyer` / `seller` | 买方、卖方 |
| `deletedAt` | 软删除时间 |

关系：

- 一个销售订单属于一个客户。
- 一个销售订单可以有多条销售明细。
- 一个销售订单可以关联多个采购订单、发货单和财务流水。

### 销售订单明细 `SalesOrderItem`

实际表：`fact_crm_sales_order_detail`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `salesOrderNo` | 销售订单号 |
| `productNo` | 产品编号 |
| `itemNo` | 序号 |
| `facNo` | 工厂/公司编号 |
| `itemName` | 产品名称 |
| `itemPic` | 产品图片 |
| `oeNo` | OE/OEM 编号 |
| `qty` | 数量 |
| `currency` | 币种 |
| `exchangeRate` | 汇率 |
| `exFactoryPrice` | 出厂价 |
| `totalAmountRmb` | RMB 总金额 |

删除销售订单时，明细级联删除。

### 采购订单 `PurchaseOrder`

实际表：`fact_crm_purchase_order`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `poNo` | 采购单号，主键 |
| `linkedSalesNo` | 关联销售订单号 |
| `oemNo` | OEM 编号 |
| `supplier` | 供应商 |
| `contractNo` / `contractDate` | 合同号和订立日期 |
| `deliveryDate` | 交货日期 |
| `qty` / `purchaseQty` | 数量/采购数量 |
| `unitPrice` / `totalAmount` | 单价和总金额 |
| `freight` | 运费 |
| `packaging` | 包装要求 |
| `shippingMark` | 运输标记 |
| `state` | 采购单状态 |
| `partyBuyer*` / `partySeller*` | 买卖双方信息 |
| `mark*` | 运输标记表格字段 |
| `deletedAt` | 软删除时间 |

关系：

- 一个采购订单可关联一个销售订单。
- 一个采购订单可以有多条采购明细、发货单和财务流水。

### 采购订单明细 `PurchaseOrderItem`

实际表：`fact_crm_purchase_order_detail`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `purchaseOrderNo` | 采购单号 |
| `productNo` | 产品编号 |
| `itemNo` | 序号 |
| `customerNo` | 客户编号 |
| `productName` | 产品名称 |
| `productPic` | 产品图片 |
| `oeNo` | OE/OEM 编号 |
| `qty` | 数量 |
| `unitPrice` | 单价 |
| `totalAmount` | 总金额 |
| `packaging` | 包装要求 |
| `remarks` | 备注 |

删除采购订单时，明细级联删除。

### 发货单 `Shipment`

实际表：`fact_crm_shipment`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `shipmentNo` | 发货单号，主键 |
| `salesNo` | 关联销售订单号 |
| `purchaseNo` | 关联采购单号 |
| `shipmentDate` / `deliveryDate` | 发货日期和交付日期 |
| `logisticsCompany` | 物流公司 |
| `trackingNo` | Tracking No. |
| `qty` / `ctns` | 数量和箱数 |
| `gwTotal` / `cbm` | 总毛重和体积 |
| `remarks` | 备注 |
| `deletedAt` | 软删除时间 |

### 发货明细 `ShipmentItem`

实际表：`fact_crm_shipment_detail`

主要字段包括产品编号、OEM、描述、数量、每箱数量、箱数、长宽高、单箱净重/毛重、总净重/总毛重、CBM。

删除发货单时，明细级联删除。

### 财务流水 `FinanceEntry`

实际表：`fact_crm_finance_entry`

主要字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 流水 ID，主键 |
| `type` | 收入/支出 |
| `category` | 分类 |
| `linkedSalesNo` | 关联销售订单 |
| `linkedPurchaseNo` | 关联采购订单 |
| `amount` | 金额 |
| `currency` | 币种 |
| `exchangeRate` | 汇率 |
| `collectionFee` / `netAmount` | 手续费和净额 |
| `date` | 日期 |
| `method` | 支付方式 |
| `counterparty` | 往来方 |
| `notes` | 备注 |
| `deletedAt` | 软删除时间 |

### 附件 `Attachment`

实际表：`sys_crm_attachment`

用于记录实体附件元数据。主要字段包括 `entityType`、`entityId`、`kind`、`fileName`、`mimeType`、`storageKey`、`url`、`size`。

## API 概览

后端统一前缀：`/api/v1`

通用资源接口：

```text
GET    /api/v1/:resource
GET    /api/v1/:resource/:id
POST   /api/v1/:resource
PATCH  /api/v1/:resource/:id
DELETE /api/v1/:resource/:id
GET    /api/v1/:resource/export?format=csv|json
```

支持的 `resource`：

```text
suppliers
customers
products
salesOrders
purchaseOrders
shipments
financeEntries
```

其他接口：

```text
GET  /api/v1/health
GET  /api/v1/dashboard/summary
GET  /api/v1/products/options
POST /api/v1/uploads/product-image
```

## 导入脚本

脚本位于 `backend/scripts/`：

- `import_scania.py`：导入产品目录，目前主要处理 SCANIA sheet。
- `extract_catalogue_images.py`：提取 WPS/Excel 内嵌图片。
- `export_catalogue_row_images.ps1`：Windows Excel COM 方式导出行级图片。
- `crop_rendered_row_images.py`：裁剪渲染行图。
- `import_customers.py`：导入客户资料。
- `import_suppliers.py`：导入供应商资料。

常用示例：

```bash
cd app
python3 backend/scripts/import_customers.py --excel data/客户清单.xls --sheet Sheet1
conda run -n crm python backend/scripts/import_scania.py --dry-run --limit 5
conda run -n crm python backend/scripts/import_scania.py
conda run -n crm python backend/scripts/extract_catalogue_images.py
```

## 可选 Docker 部署

生产 Docker 配置仍保留，但当前开发阶段不是首选。

```bash
cd app
cp .env.production.example .env.production
docker compose --env-file .env.production -f docker-compose.prod.yml up --build -d
```

如果需要 Compose 同时运行 PostgreSQL：

```bash
cd app
docker compose --env-file .env.production --profile with-postgres -f docker-compose.prod.yml up --build -d
```

迁移数据库：

```bash
cd app
docker compose --env-file .env.production -f docker-compose.prod.yml exec backend npx prisma migrate deploy
```

默认生产入口：

```text
http://localhost:8808
```

## 开发注意事项

- 当前主要业务界面集中在 `frontend/src/legacy-app.js` 和 `frontend/src/styles.css`。
- 前端本机环境访问 `http://localhost:7241/api/v1`，非 localhost 环境默认使用同源 `/api/v1`。
- 后端软删除依赖 `deletedAt` 字段，列表查询默认过滤已删除数据。
- 产品图片、导入图片和上传文件依赖 `data/` 目录，部署时要持久化。
- 修改前端后运行 `cd app/frontend && npm run build`。
- 修改后端后运行 `cd app/backend && npm run build`。
