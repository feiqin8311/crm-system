# CRM System PRD

## Project Overview

- Project name: CRM system
- Goal: Build a personal-use business management system covering customer management, product catalog, purchase orders, sales order management, shipment management, and finance modules.
- Target platforms: Web and mobile
- Usage mode: Personal use
- Permission system: Not required for now
- Mobile usage: Full editing capability is required, not view-only

## Business Flow

The core business flow is:
- Customer places an order
- A sales contract or sales order is created
- The purchase process is initiated based on the sales order
- Goods are shipped
- Payment collection and expense settlement are recorded in finance

Business relationship requirements:
- Sales orders and purchase orders must be associated
- Purchase execution is driven by sales demand
- Shipment is the downstream step after purchasing and order preparation
- Finance records need to reflect receivables from customers and expenses generated during fulfillment

## Confirmed Requirements

- Web and mobile both need to support viewing and editing
- 当前项目已进入 `frontend/` 正式开发阶段；按通用开发规则，后续功能迭代默认只修改 `frontend/`，不再同步或改动 `demo/`，除非老大再次明确要求。
- 后续只要对项目做实质性修改，必须同步更新 `memory/crm-system.md`，保证技术决策、已实现行为和验证规则始终最新。
- 项目现已确定采用“双轨运行”策略：本地开发继续保留命令启动方式；生产/部署环境统一使用 `app/docker-compose.prod.yml` 运行 `frontend + backend + minio`，数据库默认连接宿主机 `127.0.0.1:5432` 上的 PostgreSQL，也支持通过 `--profile with-postgres` 启用 Compose 内置 PostgreSQL。后续涉及部署、接口地址、静态资源路径、上传文件落盘时，必须同时兼容这两种运行方式。
- 前端在非 `localhost/127.0.0.1` 环境下默认走同源 `/api/v1` 与 `/static`；当前生产容器由 `frontend/share-server.mjs` 提供静态资源并代理后端，而不是 Nginx。本地开发环境仍直连 `http://localhost:7241`。
- 生产 Docker 部署里的前后端应用镜像当前采用基于本机运行时文件的 scratch 构建：依赖 `app/docker/runtime-rootfs/` 中复制出来的 Node/OpenSSL/证书文件，避免受外网 Docker 基础镜像拉取影响。后续如果宿主机 Node/OpenSSL 发生重大变化，需要同步刷新这批 runtime 文件再重建镜像。
- 生产 Compose 中前后端容器名与镜像名现已固定为 `crm-frontend`、`crm-backend`，避免默认项目名前缀导致容器名漂移；后续脚本、监控或运维命令应优先使用这两个固定名称。
- 生产公网入口现统一收口到前端 `8808`，并由 `frontend/share-server.mjs` 提供自定义共享登录页与签名 Cookie 会话校验；共享凭据通过 `.env.production` 中的 `BASIC_AUTH_USER/BASIC_AUTH_PASSWORD` 管理，不写死进代码。登录页样式需保持“高级简洁”且兼容手机宽度。
- 后端 `7241` 与 MinIO `9000/9001` 现只绑定 `127.0.0.1`，不再直接暴露公网；云服务器安全组也应只放行业务入口端口 `8808`。
- 生产 Docker 部署必须保留 `app/data` 挂载，确保上传图片、Excel 导入资源和提取图片在容器重建后仍可用；数据库迁移采用显式执行 `prisma migrate deploy`，不在容器启动时自动跑迁移。
- 客户模块已在 2026-04-06 正式补上 `customerName/客户名称` 字段：Prisma `Customer`、后端通用资源配置、前端客户管理页、销售单客户选择展示、以及 `backend/scripts/import_customers.py` 已同步对齐。当前客户导入会把 Excel 的 `客户名称` 写入 `customerName`，只有原表确有联系人时才写入 `contactPerson`。
- 财务流水页中 `类型` 字段需同时支持预设选项和自定义输入；自定义类型保存后仍需保留并展示对应 `单号`。
- 现阶段 `frontend/` 已切换为标准 React + Vite 工程；后续默认在 `frontend/src/` 下迭代界面逻辑，不再回退到原生 DOM 拼接模式。
- 对 `frontend/src/` 做批量改动后，至少执行 `npm run build` 做构建验证；涉及交互和响应式布局时，还要补浏览器实际渲染检查，重点看手机宽度下的可编辑性。
- Excel 商品目录 `data/Catalogue主要目录以此为准.xls` 是 WPS/ET 生成的老式 `.xls`。其中嵌入图片不在普通单元格文本里，而在 OLE 流 `ETCellImageData` 中；后端已新增独立脚本可把该流解包为图片文件，并输出带坐标元数据的 `manifest.json` 供后续产品图片映射使用。
- `SCANIA` 导入脚本已接入图片 manifest：通过 Excel 行高把图片 `offsetY` 反推到工作表行号，再把命中的图片路径写入 `productImage`。当前策略允许多个产品共用同一张图片路径，不会因为重复引用复制多份物理文件。
- 后端现已把仓库 `data/` 目录作为静态资源挂到 `/static/`；前端如果读到产品表中的相对图片路径，会自动转成 `http://localhost:7241/static/...`，因此 Excel 导入出来的产品图片可以直接在页面显示。
- 前端产品图片 URL 现已对相对路径逐段做 `encodeURIComponent` 编码，并给 `<img>` 增加加载失败兜底图，避免中文目录或个别坏图把表格布局撑坏。
- 左侧侧边栏现支持桌面端折叠态：顶部折叠按钮在移动端仍控制抽屉开关，在桌面端则切换 `sidebar-collapsed` 状态，并通过 `localStorage` 记住上一次折叠结果；侧栏宽度也进一步收窄。
- 侧边栏宽度再次下调到 `176px`，折叠态为 `68px`，同时收紧了内边距和导航项左右留白，避免左栏在桌面端仍显得过宽。
- 产品清单页的 `供应商编号` 筛选已从原生 `select` 改成自定义下拉组件，默认只向下展开，不再受浏览器原生下拉方向策略影响。
- 产品清单页的 `供应商编号` 自定义下拉尺寸已对齐普通筛选输入框；产品表 `供应商价格` 列改为纯数值显示，不再自动加 `¥` 符号。
- 产品表 `supplierPrice` 现按可空数值处理：前端新建/编辑时不再默认填 `0`，留空会提交为空值；后端会把空字符串写成 `null`，不再强制补零。
- 产品清单列表列顺序已调整：`产品类目`、`产品归类` 提到第一、第二列，`车型` 挪到靠后位置，避免长车型文本占据前排视线。
- 产品清单页 KPI 口径已调整：首卡从 `SKU 数量` 改为 `OEM 数量`，第二卡从 `启用产品` 改为 `类目数量`，统计值为当前 `productCategory` 去重后的数量。
- 产品清单页的图片缩略图已增强交互：悬浮时会局部放大，点击会打开大图预览弹窗，便于在不拉高表格行高的前提下查看细节。
- 产品清单页已改为分页显示，当前前端分页大小为每页 `50` 条；筛选条件变更时会自动回到第一页，并在表格底部显示上一页/下一页与当前区间。
- 已核对 `Product` 表单与数据库字段：此前前端新建/编辑产品缺少 `supplierNo`、`salesPrice`、`remarks` 三个已入库字段，现已补齐；`updatedAt`/`deletedAt` 仍由后端维护，不在表单中暴露。产品表格列宽规则也已按当前列顺序重排，减少旧列序遗留造成的间距失衡。
- 新建/编辑产品对话框里的 `产品图片` 已从手填 URL 改成本地图片上传：前端读取本地文件后调用后端 `POST /api/v1/uploads/product-image`，后端把文件落到 `data/uploads/products/` 并返回相对路径，再写入 `productImage`。
- 客户管理页 KPI 已改为按跟进状态统计 `寄样中 / 谈判中 / 成交客户`。同时已复核客户表单与数据库字段：此前前端缺少 `notes` 字段，现已补到新建/编辑客户对话框；`createdAt` / `updatedAt` / `deletedAt` 继续由系统维护，不在表单中手填。
- 产品清单页已移除“鼠标悬浮即放大图片”的效果，避免列表滚动时视觉干扰；点击图片打开大图预览的交互保留。
- 产品清单表头文案已微调为 `供应商价格(¥)`，仅变更列名，不改变该列当前的数值展示逻辑。
- 产品清单已新增最前置 `序号` 列，序号会随当前分页连续递增，不会每翻一页重新从 1 开始。
- 产品清单页现在不会再对空图片回退到模拟占位图：`productImage` 为空时列表直接显示为空占位 `-`，新建产品也不再预填随机图片 URL。
- 产品新建/编辑对话框已移除 `状态` 和 `库存阈值` 两个输入项，当前产品录入口径只保留实际在页面上维护的业务字段。
- 产品清单页的筛选区已单独对齐：`公司编号 / OEM编号 / 品名 / 类目 / 供应商编号` 这组筛选项现在统一采用固定标签宽度和一致的控件起始位置，视觉上与 `供应商编号` 一致。
- 这套筛选对齐规则现已推广到其他业务页：销售、采购、财务等使用 `purchase-filter-row` 的筛选卡片都统一采用固定标签宽度和一致的输入起点，避免各页间距不一致。
- 统一筛选对齐时曾误把自定义下拉 `filter-combo` 外层也套成输入框样式，导致出现“双层边框”；现已修正为只对原生 `input/select` 套输入样式，自定义下拉仅保留宽度对齐。
- 业务页筛选卡片的布局现已从 `grid auto-fit` 收敛为固定宽度的横向换行布局：每个筛选项统一 `label` 宽度和项宽范围，避免由于自动拉伸导致看起来“标签和输入框间距不一致”。
- 筛选区里的原生选择框也已统一替换为与 `供应商编号` 相同的自定义下拉样式；当前已覆盖产品页 `类目`，以及财务页 `类型 / 方式`。
- 弹窗表单里的普通下拉和可自定义下拉现也统一改为 `combo-box` 风格，不再混用原生 `select`。提交时实际值通过隐藏字段入表单数据，自定义选项仍支持额外文本输入。
- 客户表的 `notes/备注` 字段已按当前口径移除：Prisma `Customer` 模型不再保留该列，前端新建/编辑客户对话框也同步去掉 `备注` 输入项，并补了数据库迁移脚本删除 `dim_crm_customer.notes`。
- Minimal UI 外壳中 `body` 仍保持 `overflow: hidden`，但实际页面滚动现由 `.minimal-workspace` 承担；`.minimal-shell`/`.minimal-workspace` 固定到视口高度并让工作区 `overflow-y: auto`，避免进入系统后页面无法滑动。自定义 `combo-box` 下拉层级已抬高，避免被周围卡片或表格区域遮住。
- Each product corresponds to one image in v1
- Technical stack is intentionally left open for the development side to decide
- A dedicated purchase order page is required
- There is no independent inventory page in v1
- Product pages must contain stock quantity fields and stock warning capability
- Sales orders and purchase orders must be linked
- Sales order pages and purchase order pages must provide delivery date warning capability
- Every business page except finance must support export
- Product pages export as PDF
- Sales order pages export as PDF

## Core Requirements

### 1. Customer Management

Goals:
- Maintain complete customer profiles
- Track customer contact information and business history
- Support quick search and filtering

Suggested fields:
- Customer ID
- Customer name
- Contact person
- Phone number
- WeChat / social contact
- Address
- Notes
- Cooperation status
- Created time
- Updated time

Core functions:
- Create customer
- Edit customer
- Delete customer
- View customer detail
- Search customer by keyword
- Filter customers by status or time
- View related sales orders under each customer
- Export customer page data
- View customer payment history in future expansion

### 2. Product Catalog

Goals:
- Manage products in a data-list format
- Display product images clearly in list and detail pages
- Support quick browsing and maintenance
- Carry stock-related information directly inside the product module

Suggested fields:
- 公司编号
- OEM编号
- 车型
- 品名
- 产品图片
- 供应商
- 供应商价格
- 产品规格
- 毛重
- 净重
- 箱规
- 库存数量
- 库存预警阈值
- 状态
- 更新时间

Product page and list display requirements:
- The product list must include the columns `公司编号`, `OEM编号`, `车型`, `品名`, `产品图片`, `供应商`, `供应商价格`, `产品规格`, `毛重`, `净重`, `箱规`, `库存`, `预警`, `操作`
- `产品图片` is the product image column
- The product detail page must preserve the same core product information structure as the list view
- One product corresponds to one image in v1

Core functions:
- Product list with image thumbnail
- Product detail page
- Create product
- Edit product
- Delete product
- Search and filter products
- Export product page data as PDF
- Maintain stock quantity directly on the product page
- Trigger stock warnings when stock quantity falls below the warning threshold
- Surface stock warning state clearly in list and detail views

### 3. Purchase Order Management

Goals:
- Create and manage purchase orders based on a structured procurement contract form
- Support generating standardized Excel procurement contracts for external use
- Connect supplier or counterpart information, product details, quantity, amount, delivery terms, and remarks in one page
- Link each purchase order with the related sales order

Suggested fields inferred from the provided procurement contract file:
- Purchase order number / contract number
- Linked sales order number
- Order creation date / contract date
- Delivery date
- Delivery status
- Delivery warning status
- Supplier or counterpart name
- Supplier code or customer code
- Product image
- Product name
- Product model / specification
- Quantity
- Unit price
- Total amount
- Currency
- Tax inclusion status
- Delivery location
- Packaging requirements
- Shipping mark
- Side mark
- Gross weight / G.W.
- Measurement / MEAS
- Company name
- Contact phone number
- Remarks
- Purchaser stamp field or export placeholder field

Core functions:
- Create purchase order
- Edit purchase order
- Delete purchase order
- View purchase order detail
- Link a purchase order to one sales order
- Select or associate product records into purchase order lines
- Auto-fill product image and basic product data when selecting products
- Auto-calculate line totals and purchase total amount
- Manage delivery date and contract date
- Show delivery date warning when the required date is approaching or overdue
- Maintain packaging, delivery location, shipping mark, and side mark fields
- Save draft and finalized purchase order states
- Export the current purchase order into an Excel file matching the provided procurement contract template structure

Purchase order page display requirements:
- Basic contract information area
- Linked sales order information area
- Counterparty information area
- Product line item table
- Contract clause / additional terms area
- Packaging and shipping mark area
- Amount summary area
- Remarks area
- Delivery warning area
- Export button placed prominently on the page

Export requirements:
- There must be an export button on the purchase order page
- Export result must be an Excel procurement contract file
- Exported file should match the provided sample template as closely as possible in structure and key fields
- Exported content must include contract number, dates, product image, quantity, amount, remarks, and contract-related text blocks
- Export behavior should support direct download after generation

### 4. Sales Order Management

Goals:
- Manage the full order process from customer order creation to shipment preparation
- Connect customer, product, quantity, price, payment data, and downstream purchasing data
- Support generating a proforma invoice or sales contract style document based on the provided template

Suggested fields inferred from the provided sales contract template:
- Sales order number
- Invoice number
- Invoice date
- Customer
- Ship-to company
- Ship-to contact
- Ship-to address
- Ship-to city and ZIP
- Ship-to country
- Ship-to telephone
- Ship-to email
- Issued-by company
- Issued-by contact
- Issued-by address
- Issued-by city and ZIP
- Issued-by country
- Issued-by telephone
- Issued-by email
- Delivery date
- Delivery status
- Delivery warning status
- Product line items
- Item serial number
- Fac. No.
- Item name
- Product image
- OE No.
- Quantity
- Ex-factory price (RMB)
- Total amount (RMB)
- Amount in words
- Payment term
- Price term
- Bank charge
- Lead time
- Ship via
- Destination
- Bank information
- Buyer signature field
- Seller signature field
- Related purchase orders
- Shipment status
- Remarks

Sales order page display requirements:
- Header information area for company title and invoice title
- Ship-to information area
- Issued-by information area
- Sales item table
- Amount summary area
- Amount in words display area
- Bank information area
- Other terms area
- Buyer and seller signature area
- Delivery warning area
- Related purchase order area

Core functions:
- Create sales order
- Edit sales order
- View order detail
- Delete sales order
- Associate customer and products
- Auto-calculate amount totals
- Generate amount in words for the total amount
- Link purchase orders to the current sales order
- Track how much of the sales order has entered purchasing status
- Show delivery date warning when the required date is approaching or overdue
- Track payment collection status
- Track shipment status
- Filter orders by time, customer, delivery date, and status
- Export the sales order as PDF in a proforma invoice or sales contract style document

### 5. Shipment Management

Goals:
- Support the shipment step after purchasing and order preparation
- Let the user manage shipment information against each sales order
- Present shipment line-item packing metrics clearly for export and fulfillment tracking

Suggested fields inferred from the provided shipment template:
- Linked sales order number
- Linked purchase order number if needed
- Shipment number
- Shipment date
- Shipment status
- Delivery date
- Delivery warning status
- Logistics company
- Tracking number
- Shipping remarks
- Item No.
- OEM
- DES
- Quantity
- PCS/CTN
- CTNS
- Length (L cm)
- Width (W cm)
- Height (H cm)
- NW/CTN (KGS)
- GW/CTN (KGS)
- N.W. Total (KGS)
- G.W. Total (KGS)
- CBM

Shipment page display requirements:
- Basic shipment information area
- Linked sales order and purchase order area
- Shipment item table
- Logistics information area
- Delivery warning area
- Remarks area
- Export button placed prominently on the page

Core functions:
- Create shipment record
- Edit shipment record
- Delete shipment record
- View shipment detail
- Record logistics information
- Maintain shipment item line metrics including carton count, dimensions, weight, and volume
- Link shipment records to sales orders and purchase orders where needed
- Show delivery date warning when the required date is approaching or overdue
- Track shipment progress from the order level
- Export shipment page data or shipment documents

### 6. Finance Module

Goals:
- Let the user clearly track customer collections and fulfillment-related expenses
- Reflect the actual cash flow and cost composition of each business process

Income-oriented suggested fields:
- Linked customer
- Linked sales order
- Collection amount
- Collection currency
- Exchange rate
- Collection fee
- Net received amount
- Collection method
- Collection date
- Notes

Expense-oriented suggested fields:
- Linked purchase order if needed
- Linked sales order if needed
- Expense type
- Logistics fee
- Handling fee
- Packaging expense
- Exchange rate
- Exchange settlement fee
- Material cost
- Other expense amount
- Expense currency
- Payment date
- Payment method
- Counterparty
- Notes

Core functions:
- Record customer collections
- Support collection methods such as bank transfer or other payment channels
- Record exchange rate and fee impact on collections
- Record logistics fees, packaging fees, handling fees, exchange settlement fees, material costs, and other expenses
- Associate finance entries with sales orders and purchase orders where relevant
- Show receivable and expense summaries
- Provide financial summary dashboard
- Monthly statistics
- Support later expansion to more refined accounting views

## Suggested Information Architecture

Main modules:
- Dashboard
- Customers
- Products
- Purchase Orders
- Sales Orders
- Shipment
- Finance
- Settings

Suggested navigation:
- Web: left sidebar + top bar
- Mobile: bottom tabs + list/detail flow

## Cross-Platform Product Requirements

### Web
Suitable for:
- Daily data entry
- Bulk product maintenance
- Purchase order creation and export
- Sales order creation and modification
- Shipment tracking
- Financial summary review

### Mobile
Suitable for:
- Full editing of customers, products, purchase orders, sales orders, and shipment records
- Quick stock updates on product pages
- Quick lookup while outside
- Taking or uploading product images
- Quick updates to collection status, delivery date, shipment status, or notes

Product requirement:
- Mobile is not view-only; it must support end-to-end business operations

## Warning Mechanism Requirements

The system should provide business warnings in visible positions on relevant pages.

Warning types:
- Stock quantity warning on the product page
- Delivery date warning on sales order pages
- Delivery date warning on purchase order pages
- Delivery date warning on shipment pages

Warning expectations:
- Warning state should be visible in list view and detail view
- Imminent deadlines and overdue deadlines should be distinguishable
- Warning information should help prioritize follow-up actions quickly

## Export Requirements

General export rule:
- Every business page except finance must support export
- Export button should be visible in list pages or detail pages where business data is managed
- Exported content should match the business purpose of the page instead of using one generic format for all modules

Module-level export expectations:
- Customer pages support exporting customer data as Excel
- Product pages support exporting product data as PDF
- Purchase order pages support exporting procurement contract Excel files based on the provided template
- Sales order pages support exporting proforma invoice or sales contract style documents as PDF based on the provided template
- Shipment pages support exporting shipment-related data or documents as Excel

## Key Product Principles

- Fast entry and editing for daily operations
- Data list first, because this is a business management tool
- Important figures always visible
- Consistent experience across web and mobile
- Keep first version practical and easy to iterate
- Leave implementation choices to the development side
- Template-based export must be stable and usable in real business scenarios
- Business relationship visibility matters more than isolated single-page management

## MVP Scope

The first version should include:
- Customer management
- Product catalog with image list and stock warning
- Purchase order page with Excel export
- Sales order management with purchase linkage
- Shipment management
- Delivery date warning for sales orders, purchase orders, and shipment pages
- Basic finance records and summary
- Web full editing capability
- Mobile full editing capability
- Product image upload and display

## Future Expansion

Possible later additions:
- Multi-user permissions
- Supplier management as an independent module
- Purchase order approval flow
- Data export to more formats such as PDF
- Barcode / QR code support
- Customer follow-up records
- Message reminders
- Cloud sync
- Printing support for orders and contracts
- More refined cost accounting and settlement views

## Open Questions

Items still needing confirmation:
- Is there only one warehouse concept behind the product stock field, or should multi-warehouse become a planned feature now?
- Does the current purchase order page serve both supplier purchasing and external procurement contract scenarios, or only one of them?
- Do orders need printing capability later?
- Does shipment need a separate printable packing list later?

## Implementation Priority

Priority order:
1. Product catalog with stock fields and warning
2. Customer management
3. Sales order management and business linkage
4. Purchase order page and Excel export
5. Shipment management
6. Delivery warning and business reminders
7. Finance overview
8. Mobile experience optimization
9. Export and printing enhancements

## 2026-03-14 Updates

- Product list/table updated to columns: 公司编号、OEM编号、车型、品名、产品图片、供应商、供应商价格、产品规格、毛重、净重、箱规、库存、预警、操作; product form + mock data adjusted accordingly.
- Sales order list now uses product-style columns: 销售订单、采购单号、公司编号、OEM编号、车型、品名、产品图片、供应商、供应商价格、产品规格、毛重、净重、箱规、库存、预警、操作.
- Purchase order list now uses product-style columns: 采购单号、销售单号、公司编号、OEM编号、车型、品名、产品图片、供应商、供应商价格、产品规格、毛重、净重、箱规、库存、预警、操作.
- Sales detail modal: header badges removed; SHIP TO + ISSUED BY reordered; OTHER TERMS now PaymentTerm/PriceTerm/BankCharge/LeadTime/ShipVia/Destination; BANK INFORMATION labels blank; Buyer/Seller row added; detail fields editable with save writing to front-end mock data.
- Purchase detail modal: contract info adjusted (采购方优先、合同号、订立日期、交货日期、供货方); 执行信息面板 removed; table headers changed to 客户编号/产品名称/产品图片/OE编号/数量/单价-人民币不含税/总金额-人民币不含税/包装要求/备注; 总计行去掉单价汇总与状态; 运输标记区加高并可编辑; added buyer/seller info table under transport mark; footer备注行 removed; detail fields editable with save writing to mock data.
- Filters: purchase list has 采购单号/销售单号/公司编号/OEM编号/供应商 inputs in one row; supplier filter is a select; filters right-aligned; sales list filters moved to top-right header area left of “新建销售单”.
- UI tweaks: modal widths adjusted; filter row styling moved to horizontal label+input; removed subtitles on 产品清单/采购订单/发货管理 pages.

### 2026-03-14 Review Notes
- Fix: blank page caused by duplicate `const rows` declaration in `renderSales`; resolved by removing the duplicate and running `node --check demo/app.js` after large edits.

## 2026-03-15 Updates

- Added separate `frontend/` React entry shell while keeping `demo/` as the current static reference; both directories are kept functionally aligned.
- Header filters refactored into the top-right area for desktop flows; purchase and sales list filters now share the same desktop placement pattern, and product list gained header filters.
- Sales list: added `销售价格` column next to `供应商价格`.
- Purchase list: added `采购单涉及运费` column.
- Shipment module: sales order / purchase order cells are clickable and now open the existing sales-detail / purchase-detail dialogs in read-only mode.
- Finance module revised:
  - type options changed to `收入 / 物流费 / 手续费 / 货代费用 / 买单费 / 包材费`
  - currency options changed to `RMB / USD`
  - method options changed to `银行 / 微信支付 / 支付宝 / xtransfer`

## 2026-03-21 Updates

- `frontend/` 已正式重构为标准 React 18 + Vite 工程，新增 `package.json`、`vite.config.js`、`src/main.jsx`、`src/App.jsx`、`src/styles.css`。
- 旧的 `frontend/app.js`、`frontend/main.js`、`frontend/styles.css` 原生 DOM 入口已移除；当前界面逻辑统一收敛到 React 组件树。
- UI 方向改为一套响应式 CRM 控制台：桌面端使用侧边栏 + 列表/详情双栏，移动端切换为抽屉导航、单列卡片和模态编辑。
- 当前 React 版本先接入了 mock 数据，后续已切换到后端真实数据源；六个业务模块的基础 CRUD、搜索、详情查看、告警展示和导出入口都保留了下来。
- 验证基线已切换为 `cd frontend && npm run build`；本次重构已完成构建通过。
- Blank page post-migration root cause: Vite initially lacked `@vitejs/plugin-react`, causing JSX to compile in classic mode and the browser to hit `React is not defined` at runtime. Fix was to add `@vitejs/plugin-react` in `frontend/vite.config.js`, install the dependency, and restart the dev server.
- WSL dev note: current expected frontend address is `http://127.0.0.1:6137/` or `http://localhost:6137/`, and backend API is `http://127.0.0.1:7241/api/v1`.
- UI baseline rule updated: the visual shell must stay aligned with the old `crm-system2/frontend` version, specifically the `Inter + Phosphor` look, left sidebar, sticky top header, KPI cards, and white/light-gray card system. Future React refactors should preserve this UI direction unless the user explicitly requests a redesign.
- Recovery fix on 2026-03-21: after the accidental redesign, `frontend/index.html`, `frontend/src/styles.css`, and `frontend/src/App.jsx` were adjusted to restore the original UI style while keeping the React + Vite implementation.
- Final correction on 2026-03-21: layout restoration should not stop at “style similarity”. The current `frontend/` now uses the original `crm-system2/frontend` shell and legacy module logic as the source of truth:
  - `frontend/src/main.jsx` renders the old sidebar/header/KPI/content structure unchanged.
  - `frontend/src/legacy-app.js` is copied from the old `frontend/app.js` and currently drives module rendering.
  - `frontend/src/styles.css` is restored from the old `frontend/styles.css` with only invalid trailing CSS removed.
- Frontend structure cleanup on 2026-04-26: low-risk dead code and template residue were removed without changing the active CRM rendering path.
  - Legacy business helper modules were moved out of the `frontend/src/` root into `frontend/src/legacy/{modules,resources,shared,ui}/`, and `frontend/src/legacy-app.js` now imports from those scoped folders.
  - The unused dashboard template chain (`components/dashboard/content.tsx`, `stats-cards.tsx`, `monthly-views-chart.tsx`, `recent-uploads.tsx`, `campaigns-table.tsx`) was deleted because it was not mounted by `main.jsx`.
  - Redundant UI wrappers that only served the deleted template path were removed; `separator.tsx`, `skeleton.tsx`, and `tooltip.tsx` were kept because `components/ui/sidebar.tsx` still depends on them.
  - Shared text-normalization and query-param helpers now live under `frontend/src/legacy/shared/`, with node-based tests covering the extracted behavior.
- Legacy core split on 2026-04-26: `frontend/src/legacy-app.js` no longer owns the full runtime/platform layer.
  - API origin resolution, retrying fetch wrapper, upload helper, and sidebar runtime constants now live in `frontend/src/legacy/core/runtime.js`.
  - Resource endpoint metadata, date normalization, row normalization, and payload filtering now live in `frontend/src/legacy/core/resource-adapter.js`.
  - Legacy list/store bootstrapping state now starts from `frontend/src/legacy/core/resource-state.js`.
  - Node tests were added for the new core layer so future cleanup can continue with behavior checks instead of blind file moves.
- Until the user approves a new redesign, any React refactor must preserve the exact existing layout, button placement, module hierarchy, and visual density from this restored baseline.
- Header filter layout fix on 2026-03-21: top filter bars for sales/purchase/product/finance should keep the original style but must no longer hard-compress into one row. `frontend/src/styles.css` now lets `.purchase-filter-row` use responsive grid wrapping and makes header filters expand before squeezing inputs.
- Wide-table responsiveness rule on 2026-03-21: business tables such as sales/purchase/product should not compress columns until text stacks vertically. `frontend/src/styles.css` now lets `.data-table` size to content width and uses horizontal scrolling in `.table-shell` as the fallback, while customer-specific wrapping exceptions remain intact.
- Per-page table tuning on 2026-03-21: sales, purchase, and product pages now have dedicated table classes in `frontend/src/legacy-app.js` (`sales-table`, `purchase-table`, `product-table`) with column-specific min-width and wrapping rules in `frontend/src/styles.css`. Long semantic fields like 车型 / 品名 / 规格 / 箱规 can wrap naturally, while identifiers and prices stay stable-width.
- Full-page responsiveness pass on 2026-03-21:
  - Sales page filters were moved out of the top header and embedded directly below the `销售订单列表` title inside the table card.
  - `bindHeaderFilters` now supports binding inside the content area, so sales filters continue to work after relocation.
  - Shipment and finance tables now use dedicated classes (`shipment-table`, `finance-table`) with stable column widths.
  - Toolbar blocks and embedded filter regions were given dedicated styles in `frontend/src/styles.css` so module headers, filters, and wide tables remain readable across desktop and narrower widths.
- Sales-page filter layout refinement on 2026-03-21: the embedded filters under `销售订单列表` must stay horizontal-first instead of collapsing into a single vertical stack. `frontend/src/styles.css` now gives `.toolbar-embedded-filters .purchase-filter-row` flex-wrap behavior and bounded item widths so filters wrap across rows while preserving a horizontal reading flow.
- Sales-page filter component refinement on 2026-03-21: the filter area under `销售订单列表` is now wrapped in its own `filter-panel` container with a `筛选条件` title, so the filters read as a dedicated subcomponent rather than being visually merged into the list header.
- Sales-page filter placement refinement on 2026-03-21: the sales filter component is no longer inside the list header area. It now renders as its own `.card` (`sales-filter-card`) directly above the `销售订单列表` card, so both blocks share the same width and card rhythm.
- Sales-page action placement refinement on 2026-03-21: `新建销售单` and `导出` were moved out of the global top header for the sales module. They now render right-aligned on the same row as the `销售订单列表` title inside the list card toolbar, while the global header buttons are hidden only for `salesOrders`.
- Sales-page toolbar structure refinement on 2026-03-21: the sales list card no longer uses the generic `toolbarIntro` template for its header. It now renders a dedicated two-part toolbar (`title block` + `toolbar-inline-actions`) so `销售订单列表`, `新建销售单`, and `导出` stay on the same row under normal desktop width.
- Sales-page toolbar alignment refinement on 2026-03-21: the dedicated sales list toolbar now has an explicit `sales-list-toolbar` class in `frontend/src/styles.css`, forcing the action group to stay right-aligned on desktop while still relaxing to left-aligned wrapping on narrow screens.
- Sales-page filter visual refinement on 2026-03-21: inside the standalone sales filter card, the extra gray bordered inner box was removed. Filter items now use a horizontal form pattern (`标签在左，输入框/选择框在右`) while still allowing row wrapping when width is limited.
- Sales-page filter spacing refinement on 2026-03-21: the inline sales filter fields now use a tighter label-to-control gap, a slightly smaller fixed label width, and unified `width: 100%` control sizing so the supplier select matches the text inputs visually.
- Cross-page filter normalization on 2026-03-21: product, purchase, and finance pages now follow the same sales-style filter layout pattern by rendering their filter controls inside a standalone card above the table. These filter cards reuse the same horizontal label/control form structure and are bound from the content area instead of the top header.
- Page action normalization on 2026-03-21: all non-dashboard page action buttons were moved out of the global top header and into each module's own list-card toolbar. Customers, products, sales, purchase, shipment, and finance now keep their primary actions in the same right-aligned place on the list row, while the global header create/export buttons stay hidden for module views.
- Backend scaffold on 2026-03-21: a new `backend/` workspace was added with NestJS + Prisma + PostgreSQL, a root `docker-compose.yml` for Postgres and MinIO, and a Prisma schema/seed set that mirrors the current CRM field set. The backend currently exposes a generic `/api/v1` CRUD surface, a dashboard summary endpoint, and a downloadable export scaffold.
- Local database setup on 2026-03-21: PostgreSQL 14 was installed inside WSL2, the `crm` database was created, the app connects through local credentials stored only in `backend/.env`, Prisma migration `20260321122203_init` was applied, and `npm run db:seed` populated the initial data. The database user was granted `CREATEDB` and ownership of the seeded CRM objects for Prisma shadow-db and migration support.
- Warehouse-style table naming on 2026-03-21: the physical PostgreSQL tables were renamed to `dim_crm_customer`, `dim_crm_product`, `fact_crm_sales_order`, `fact_crm_sales_order_detail`, `fact_crm_purchase_order`, `fact_crm_purchase_order_detail`, `fact_crm_shipment`, `fact_crm_shipment_detail`, `fact_crm_finance_entry`, and `sys_crm_attachment`. Prisma models stay unchanged in code and use `@@map` to bind to those warehouse-style table names.
- Product source-field import on 2026-03-21: `dim_crm_product` now also has `supplierNo` and `remarks` columns for Excel ingestion. A new Python import script `backend/scripts/import_scania.py` reads `data/Catalogue主要目录以此为准.xls`, imports only the `SCANIA` sheet for now, treats merged `A` rows as `productClassification`, maps `C:I` into product fields, splits OEM text on any whitespace, and emits one product row per OEM token so space-separated values like `2655834 2414344` become separate records in `oemNo`; the product table itself is keyed by `oemNo`, and rows with empty OEM values are skipped. The script also strips Prisma's `?schema=public` query before connecting with `psycopg2`.
- Import environment on 2026-03-21: the Python import workflow now uses a dedicated conda environment named `crm` instead of `base`. It was cloned from the existing import env and verified with `conda run -n crm python backend/scripts/import_scania.py --dry-run --limit 1`; the environment contains `xlrd` and `psycopg2-binary`.
- SCANIA reimport reset on 2026-03-21: the CRM business tables were truncated with `RESTART IDENTITY CASCADE`, leaving `dim_crm_product` as the only repopulated table. The `SCANIA` sheet was then re-imported cleanly, resulting in 575 parsed product rows and 473 unique OEM-keyed products in `dim_crm_product`; all other business tables remain empty.
- SCANIA import test on 2026-03-21: the importer was run successfully against the full `SCANIA` sheet. The sheet contains 279 rows and parsed into 575 product records after expanding multi-OEM cells into one row per OEM token; PostgreSQL ended up with 473 unique `SCANIA` products in `dim_crm_product`. The new `supplierNo` and `remarks` columns were populated on matching rows.
- Frontend live-data switch on 2026-03-21: `frontend/src/legacy-app.js` no longer imports `frontend/data/mock-data.js`. It now bootstraps from the backend API at `http://127.0.0.1:7241/api/v1`, uses live `GET/POST/PATCH/DELETE` calls for all module CRUD actions, and exports from the backend CSV endpoint instead of local placeholders.
- Product pagination fix on 2026-03-21: the backend generic list endpoint had a hard `pageSize` cap of `200`, which caused the frontend product page to load only the first 200 products even when requesting 1000 rows. This made company-number filters appear incomplete after OEM-level product expansion. The cap was raised to `1000` so the current frontend bootstrap request can load the full product set.
- Frontend API host adjustment on 2026-03-21: the frontend API base was switched from `http://127.0.0.1:7241/api/v1` to `http://localhost:7241/api/v1` to avoid browser-side fetch failures when accessing the WSL backend from Windows.
- Product filter adjustment on 2026-03-21: the product-list filter card no longer includes a `车型` field. The previous `供应商` dropdown was replaced with a `供应商编号` dropdown, and product-page filtering now matches `supplierNo` instead of supplier name.
- Product list refinement on 2026-03-21: the product-page filter card now uses a tighter label-to-control gap, includes a `类目` dropdown bound to `productCategory`, and the list-table `库存` column now renders only the stock quantity value instead of `stockQty/stockThreshold`.
- Product table presentation update on 2026-03-21: the product-list table now centers its cell content, and the `车型` column no longer expands to full multiline text. It renders as a single-line ellipsis with the complete value preserved in the hover title.
- Layout refinement on 2026-03-21: the left sidebar width was reduced from `240px` to `212px` to make the desktop content area less cramped while preserving the existing navigation structure.
- Customer follow-up status on 2026-03-21: the customer module now includes a dedicated `跟进状态` field with `新客户 / 寄样中 / 谈判中 / 成交客户 / 返单客户 / 流失客户` choices. Frontend customer lists, edit forms, mock data, and the backend `Customer.followStatus` schema/seed were aligned to the same values.
- Field-set normalization on 2026-03-21: product rows now expose `产品类目 / 产品归类`; sales rows were simplified to `销售订单 / 采购单号 / 客户编号`, while the sales detail panel now carries `销售订单 / OEM编号 / 销售价格 / 销售数量`; purchase rows stay `采购单号 / 销售单号 / OEM编号 / 采购数量 / 运费`; shipment rows stay `发货单号 / 销售单 / 采购单 / 交付日 / 物流公司 / Tracking`; finance rows keep the `对应单号` label. Frontend mock data, Prisma schema, seed data, and backend numeric parsing were aligned to the same field set, and empty numeric/date payload values are now stripped before persistence.
  - list columns simplified to a single `单号` column instead of separate sales/purchase columns
  - form now uses a single `单号` field and maps it to sales or purchase automatically by type
  - removed summary subtitle / income-expense badges
  - added `备注` column
  - moved `备注` below `方式`
  - removed cancel button and right-aligned save button
  - added top-right finance filters: `类型 / 方式 / 搜索`
- Ngrok was restarted when needed and later closed/opened per request.
- Currency field scope adjustment on 2026-03-22: `fact_crm_sales_order_detail` now has an explicit `currency` column via Prisma `SalesOrderItem.currency`, while `fact_crm_finance_entry` keeps its existing `currency` field unchanged. This was intentionally kept as a minimal schema-only change so other order/settlement tables and UI flows remain untouched for now.
- Currency UI follow-up on 2026-03-22: the sales-order page now exposes `itemCurrency` in the single-row order-item editor and converts that flat UI field into `items[0].currency` when saving a sales order, so the backend can persist the value to `fact_crm_sales_order_detail.currency`. The finance page already had a `currency` form field; its list table now also shows the currency column explicitly.
- Sales detail exchange-rate follow-up on 2026-03-22: `fact_crm_sales_order_detail` now also has `exchangeRate`, and the sales-order item editor exposes it as `itemExchangeRate`. Frontend save validation now blocks submission when the sales-detail currency is `USD` but the exchange rate is empty or not greater than zero.
- Finance exchange-rate follow-up on 2026-03-22: purchase flows remain RMB-only and were intentionally left unchanged. The finance module already had `exchangeRate` in the backend model; the frontend now exposes it in the finance form and shows it as a dedicated list column.
- Finance table spacing refinement on 2026-03-22: the finance list no longer uses one shared min-width bucket for most columns. Short fields such as `类型 / 币种 / 汇率 / 日期 / 方式` now stay compact, while `对应单号` and `备注` get wider, wrapping-friendly columns so the table spacing reads more naturally and adapts better to content length.
- Shipment dialog cleanup on 2026-03-22: although the backend schema still retains `ShipmentItem`, the current business/UI scope does not use a shipment-detail editor. The `发货明细 (Shipment Item)` block was therefore removed from the frontend shipment create/edit dialog so the modal matches the active shipment field set more closely.
- Purchase table field realignment on 2026-03-22: the purchase-order page now follows the current field set `采购单号 / 销售单号 / 客户编号 / OEM编号 / 采购数量 / 采购单价 / 采购总金额 / 包装要求 / 备注 / 运费`. The list columns, purchase form labels, and amount calculation logic were aligned accordingly, with `采购总金额` now computed from `采购数量 * 采购单价`.
- Purchase date-field follow-up on 2026-03-22: the purchase-order page now also includes `订立日期` and `交货日期` in both the list table and the create/edit dialog. The purchase list column-width rules were updated so these two date fields stay compact without collapsing the longer packaging/remarks columns.

### 2026-03-15 Review Notes
- What went well: finance flow rules became clearer after unifying `单号` and constraining type→income/expense mapping; desktop header filters are now more consistent across modules.
- Issues found: I repeatedly failed to send 3-minute progress updates during long edits; I also spent too long on mobile adaptation and layout debugging before giving a concise checkpoint.
- Next-step standard: during long tasks, send a concise progress update every <=3 minutes even if still debugging; prioritize desktop-requested scope first before expanding into mobile work.
- Finance form follow-up: `frontend/app.js` now uses a native `select` for `类型`, with a `自定义` option that reveals a text input only when needed; the finance dialog also removes the `取消` button by honoring empty `resetLabel`.
