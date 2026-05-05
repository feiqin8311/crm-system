# Backend

This backend is scaffolded with NestJS + Prisma + PostgreSQL.

## Local Setup

```bash
cd ..
docker compose up -d postgres minio

cd backend
npm install
cp .env.example .env
npx prisma migrate dev --name init
npx prisma db seed
npm run dev
```

## API

- `GET /api/v1/health`
- `GET /api/v1/dashboard/summary`
- `GET/POST/PATCH/DELETE /api/v1/customers`
- `GET/POST/PATCH/DELETE /api/v1/products`
- `GET/POST/PATCH/DELETE /api/v1/salesOrders`
- `GET/POST/PATCH/DELETE /api/v1/purchaseOrders`
- `GET/POST/PATCH/DELETE /api/v1/shipments`
- `GET/POST/PATCH/DELETE /api/v1/financeEntries`
- `GET /api/v1/:resource/export?format=csv|json`

## Notes

- Frontend now loads live data from the backend API on `http://127.0.0.1:7241/api/v1`.
- Backend now also serves the repository `data/` directory as static files under `http://localhost:7241/static/`.
- Backend now exposes `POST /api/v1/uploads/product-image` for local product image uploads. The frontend sends base64 image payloads, the backend writes them into `data/uploads/products/`, and returns the relative path for `productImage`.
- PostgreSQL schema and seed data are defined in `backend/prisma/`.
- The export layer is scaffolded and currently emits CSV or JSON from the API layer; module-specific PDF/XLSX rendering can be added on top of the same endpoints.

## Excel Import

The first import script is `backend/scripts/import_scania.py`.
The image extraction script is `backend/scripts/extract_catalogue_images.py`.
The customer import script is `backend/scripts/import_customers.py`.

Examples:

```bash
conda run -n crm python backend/scripts/import_scania.py --dry-run --limit 5
conda run -n crm python backend/scripts/import_scania.py --limit 5
conda run -n crm python backend/scripts/import_scania.py
python3 backend/scripts/import_customers.py --excel data/客户清单.xls --sheet Sheet1
conda run -n crm python backend/scripts/extract_catalogue_images.py
powershell.exe -NoProfile -ExecutionPolicy Bypass -File backend/scripts/export_catalogue_row_images.ps1
```

- The script reads `data/Catalogue主要目录以此为准.xls`.
- It currently imports only the `SCANIA` sheet.
- `dim_crm_product` now uses a generated `id` as the primary key, and `companyNo + oemNo` as the business-unique key; rows with empty OEM values are skipped.
- `A` column merged rows are treated as `productClassification`.
- `C:I` map into product fields, including the new `supplierNo` and `remarks` columns.
- OEM text is normalized by splitting on any whitespace. Each OEM token becomes its own product row, so values like `2655834 2414344` or multiline cells are imported as separate records in `oemNo`.
- The script strips the `?schema=public` query from `DATABASE_URL` before connecting with `psycopg2`.
- The `.xls` file also contains a WPS-specific `ETCellImageData` stream. `extract_catalogue_images.py` can unpack that stream, write the embedded media files into `data/extracted_images/Catalogue主要目录以此为准/`, and emit a `manifest.json` with image metadata such as `relId`, source file name, and placement coordinates.
- `import_scania.py` now reads that `manifest.json`, maps image placement `offsetY` values back to SCANIA row numbers through Excel row heights, and writes the matched image path into `productImage`.
- The workbook does not contain one embedded image per product row. Current extraction yields 66 physical image files and 68 placement records for the whole workbook; the SCANIA import can currently map a subset of product rows to shared image files.
- Those imported image paths are relative paths such as `extracted_images/Catalogue主要目录以此为准/image36.png`; the frontend converts them into backend static URLs under `/static/`.
- `export_catalogue_row_images.ps1` is the Windows fallback: it opens the workbook via Excel COM, renders the `PIC` cell for each product row, filters near-blank captures, and writes a row-level manifest under `data/rendered_row_images/Catalogue主要目录以此为准/manifest.json`.
- `import_scania.py` now prefers those rendered row images when available, then falls back to embedded-image extraction.
- `import_customers.py` imports customer archives from `.xls`, upserts by `客户编号`, writes `客户名称` into the new `customerName` column, and only writes `联系人` when the sheet actually provides a dedicated contact value.
