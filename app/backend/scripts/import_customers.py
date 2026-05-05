#!/usr/bin/env python3
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit, urlunsplit

import psycopg2
import xlrd


ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / 'backend'
DEFAULT_EXCEL = ROOT_DIR / 'data' / '客户清单.xls'
DEFAULT_SHEET = 'Sheet1'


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


def build_communication_method(*parts: str | None) -> str | None:
    values = [part for part in (as_text(part) for part in parts) if part]
    return ' / '.join(values) if values else None


def build_records(excel_path: Path, sheet_name: str) -> list[dict[str, str | None]]:
    workbook = xlrd.open_workbook(str(excel_path))
    sheet = workbook.sheet_by_name(sheet_name)
    if sheet.nrows == 0:
        return []

    header = [as_text(cell) or '' for cell in sheet.row_values(0)]
    header_index = {name: idx for idx, name in enumerate(header)}

    def read(row: list[Any], key: str) -> str | None:
        idx = header_index.get(key)
        if idx is None or idx >= len(row):
            return None
        return as_text(row[idx])

    records: list[dict[str, str | None]] = []
    for row_number in range(1, sheet.nrows):
        row = sheet.row_values(row_number)
        customer_id = read(row, '客户编号')
        customer_name = read(row, '客户名称')
        if not customer_id:
            continue

        contact_person = read(row, '联系人') or customer_name
        communication_method = build_communication_method(
            read(row, '网站'),
            read(row, '邮箱'),
            read(row, 'QQ'),
            read(row, '微信'),
            read(row, '备注')
        )

        records.append({
            'id': customer_id,
            'customerName': customer_name,
            'phone': read(row, '电话'),
            'fax': read(row, '传真'),
            'mobile': read(row, '手机'),
            'address': read(row, '地址'),
            'postalCode': None,
            'contactPerson': contact_person if contact_person != customer_name else None,
            'title': read(row, '职务'),
            'communicationMethod': communication_method,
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
                        INSERT INTO "dim_crm_customer" (
                          "id", "customerName", "phone", "fax", "mobile", "address", "postalCode",
                          "contactPerson", "title", "communicationMethod", "updatedAt"
                        ) VALUES (
                          %(id)s, %(customerName)s, %(phone)s, %(fax)s, %(mobile)s, %(address)s, %(postalCode)s,
                          %(contactPerson)s, %(title)s, %(communicationMethod)s, NOW()
                        )
                        ON CONFLICT ("id") DO UPDATE SET
                          "customerName" = EXCLUDED."customerName",
                          "phone" = EXCLUDED."phone",
                          "fax" = EXCLUDED."fax",
                          "mobile" = EXCLUDED."mobile",
                          "address" = EXCLUDED."address",
                          "postalCode" = EXCLUDED."postalCode",
                          "contactPerson" = EXCLUDED."contactPerson",
                          "title" = EXCLUDED."title",
                          "communicationMethod" = EXCLUDED."communicationMethod",
                          "updatedAt" = NOW()
                        ''',
                        record
                    )
        return len(records)
    finally:
        connection.close()


def main() -> int:
    parser = argparse.ArgumentParser(description='Import customers from Excel into CRM database.')
    parser.add_argument('--excel', type=Path, default=DEFAULT_EXCEL, help='Path to the customer Excel file.')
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
