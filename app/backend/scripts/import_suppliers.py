#!/usr/bin/env python3
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit, urlunsplit

import psycopg2
from openpyxl import load_workbook


ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / 'backend'
DEFAULT_EXCEL = ROOT_DIR / 'data' / '供应商管理-表格全文.xlsx'
DEFAULT_SHEET = '表格全文'


def load_env_file(path: Path) -> None:
    if not path.exists():
        return

    for raw_line in path.read_text(encoding='utf-8').splitlines():
        line = raw_line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue

        key, value = line.split('=', 1)
        key = key.strip()
        value = value.strip()
        if value and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1]

        if key and key not in os.environ:
            os.environ[key] = value


def as_text(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    text = str(value).strip()
    return text or None


def build_records(excel_path: Path, sheet_name: str) -> list[dict[str, str | None]]:
    workbook = load_workbook(excel_path, read_only=True, data_only=True)
    if sheet_name not in workbook.sheetnames:
        raise ValueError(f'Sheet not found: {sheet_name}')

    sheet = workbook[sheet_name]
    rows = list(sheet.iter_rows(values_only=True))
    if not rows:
      return []

    header = [as_text(cell) or '' for cell in rows[0]]
    header_index = {name: idx for idx, name in enumerate(header)}

    def read(row: tuple[Any, ...], key: str) -> str | None:
        idx = header_index.get(key)
        if idx is None or idx >= len(row):
            return None
        return as_text(row[idx])

    records: list[dict[str, str | None]] = []
    for row in rows[1:]:
        supplier_no = read(row, '供应商编号')
        supplier_name = read(row, '供应商名称')
        if not supplier_no or not supplier_name:
            continue

        records.append({
            'supplierNo': supplier_no,
            'supplierName': supplier_name,
            'contactPerson': read(row, '联系人'),
            'title': read(row, '职务'),
            'mobile': read(row, '手机'),
            'phone': read(row, '电话'),
            'fax': read(row, '传真'),
            'address': read(row, '地址'),
            'website': read(row, '网站'),
            'email': read(row, '邮箱'),
            'qq': read(row, 'QQ'),
            'wechat': read(row, '微信'),
            'remarks': read(row, '备注')
        })

    return records


def import_records(database_url: str, records: list[dict[str, str | None]]) -> int:
    if not records:
        return 0

    parsed = urlsplit(database_url)
    normalized_url = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, '', parsed.fragment))
    connection = psycopg2.connect(normalized_url)
    try:
        with connection:
            with connection.cursor() as cursor:
                for record in records:
                    cursor.execute(
                        '''
                        INSERT INTO "dim_crm_supplier" (
                          "supplierNo", "supplierName", "contactPerson", "title",
                          "mobile", "phone", "fax", "address", "website",
                          "email", "qq", "wechat", "remarks", "updatedAt"
                        ) VALUES (
                          %(supplierNo)s, %(supplierName)s, %(contactPerson)s, %(title)s,
                          %(mobile)s, %(phone)s, %(fax)s, %(address)s, %(website)s,
                          %(email)s, %(qq)s, %(wechat)s, %(remarks)s, NOW()
                        )
                        ON CONFLICT ("supplierNo") DO UPDATE SET
                          "supplierName" = EXCLUDED."supplierName",
                          "contactPerson" = EXCLUDED."contactPerson",
                          "title" = EXCLUDED."title",
                          "mobile" = EXCLUDED."mobile",
                          "phone" = EXCLUDED."phone",
                          "fax" = EXCLUDED."fax",
                          "address" = EXCLUDED."address",
                          "website" = EXCLUDED."website",
                          "email" = EXCLUDED."email",
                          "qq" = EXCLUDED."qq",
                          "wechat" = EXCLUDED."wechat",
                          "remarks" = EXCLUDED."remarks",
                          "updatedAt" = NOW()
                        ''',
                        record
                    )
        return len(records)
    finally:
        connection.close()


def main() -> int:
    parser = argparse.ArgumentParser(description='Import suppliers from Excel into CRM database.')
    parser.add_argument('--excel', type=Path, default=DEFAULT_EXCEL, help='Path to the supplier Excel file.')
    parser.add_argument('--sheet', default=DEFAULT_SHEET, help='Worksheet name to import.')
    args = parser.parse_args()

    if not args.excel.exists():
        print(f'Excel file not found: {args.excel}', file=sys.stderr)
        return 1

    load_env_file(BACKEND_DIR / '.env')
    database_url = os.environ.get('DATABASE_URL')
    if not database_url:
        print('DATABASE_URL is not configured.', file=sys.stderr)
        return 1

    records = build_records(args.excel, args.sheet)
    imported = import_records(database_url, records)
    print(f'excel={args.excel}')
    print(f'sheet={args.sheet}')
    print(f'imported={imported}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
