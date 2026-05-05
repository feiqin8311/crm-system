#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from typing import Any

import psycopg2
import xlrd


ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / 'backend'
DEFAULT_EXCEL = ROOT_DIR / 'data' / 'Catalogue主要目录以此为准.xls'
DEFAULT_SHEET = 'all'
DEFAULT_IMAGE_DIR = ROOT_DIR / 'data' / 'extracted_images' / 'Catalogue主要目录以此为准'
DEFAULT_IMAGE_MANIFEST = DEFAULT_IMAGE_DIR / 'manifest.json'
DEFAULT_RENDERED_IMAGE_DIR = ROOT_DIR / 'data' / 'rendered_row_images' / 'Catalogue主要目录以此为准'
DEFAULT_RENDERED_IMAGE_MANIFEST = DEFAULT_RENDERED_IMAGE_DIR / 'manifest.json'
EMU_PER_TWIP = 12700 / 20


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


def normalize_multiline(value: Any) -> str | None:
    text = as_text(value)
    if not text:
        return None
    lines = [line.strip() for line in text.replace('\r', '\n').split('\n')]
    compacted = [line for line in lines if line]
    if not compacted:
        return None
    return '\n'.join(compacted)


def split_oem_tokens(value: Any) -> list[str]:
    text = as_text(value)
    if not text:
        return []

    # Split on any whitespace, including spaces, tabs, and newlines.
    tokens = re.split(r'\s+', text.strip())
    if not tokens:
        return []

    deduped: list[str] = []
    seen: set[str] = set()
    for token in tokens:
        token = token.strip()
        if not token:
            continue
        if token in seen:
            continue
        seen.add(token)
        deduped.append(token)

    return deduped


def build_section_rows(sheet: xlrd.sheet.Sheet) -> set[int]:
    rows: set[int] = set()
    for rlo, rhi, clo, chi in sheet.merged_cells:
        if clo == 0 and chi >= 8:
            rows.add(rlo)
    return rows


def load_image_manifest(manifest_path: Path) -> list[dict[str, Any]]:
    if not manifest_path.exists():
        return []
    payload = json.loads(manifest_path.read_text(encoding='utf-8-sig'))
    return payload.get('images', [])


def build_rendered_row_image_map(manifest_path: Path) -> dict[str, dict[int, str]]:
    if not manifest_path.exists():
        return {}

    payload = json.loads(manifest_path.read_text(encoding='utf-8-sig'))
    row_map: dict[str, dict[int, str]] = {}
    for image in payload.get('images', []):
        sheet_name = str(image.get('sheetName') or '').strip()
        row_index = image.get('rowIndex')
        relative_path = str(image.get('relativePath') or '').strip().replace('\\', '/')
        while relative_path.startswith('../'):
            relative_path = relative_path[3:]
        if not sheet_name or row_index is None or not relative_path:
            continue
        row_map.setdefault(sheet_name, {})[int(row_index)] = f'rendered_row_images/Catalogue主要目录以此为准/{relative_path}'

    return row_map


def split_image_segments(placements: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    if not placements:
        return []

    segments: list[list[dict[str, Any]]] = []
    current_segment = [placements[0]]
    previous_offset_y = placements[0].get('offsetY') or 0

    for placement in placements[1:]:
        offset_y = placement.get('offsetY') or 0
        if offset_y < previous_offset_y:
            segments.append(current_segment)
            current_segment = [placement]
        else:
            current_segment.append(placement)
        previous_offset_y = offset_y

    segments.append(current_segment)
    return segments


def build_sheet_image_segments(workbook: xlrd.book.Book, manifest_path: Path) -> dict[str, list[dict[str, Any]]]:
    placements = load_image_manifest(manifest_path)
    segments = split_image_segments(placements)
    if not segments:
        return {}

    non_empty_sheet_names: list[str] = []
    for sheet in workbook.sheets():
        records = parse_catalogue_sheet(sheet, sheet.name, {})
        if records:
            non_empty_sheet_names.append(sheet.name)

    segment_map: dict[str, list[dict[str, Any]]] = {}
    for sheet_name, segment in zip(non_empty_sheet_names, segments):
        segment_map[sheet_name] = segment

    return segment_map


def build_row_image_map(sheet: xlrd.sheet.Sheet, placements: list[dict[str, Any]] | None = None) -> dict[int, str]:
    if not placements:
        return {}

    row_ranges: list[tuple[int, float, float]] = []
    current_y = 0.0
    for row_idx in range(sheet.nrows):
        info = sheet.rowinfo_map.get(row_idx)
        height_twips = info.height if info else sheet.default_row_height
        next_y = current_y + (height_twips * EMU_PER_TWIP)
        row_ranges.append((row_idx, current_y, next_y))
        current_y = next_y

    row_candidates: dict[int, list[str]] = {}
    for image in placements:
        file_name = image.get('fileName')
        offset_y = image.get('offsetY')
        height = image.get('height')
        if not file_name or offset_y is None:
            continue

        image_top_y = float(offset_y)
        image_bottom_y = image_top_y + float(height or 0)
        matched_row_idx: int | None = None
        best_overlap = -1.0
        for row_idx, row_top_y, row_bottom_y in row_ranges:
            overlap = min(image_bottom_y, row_bottom_y) - max(image_top_y, row_top_y)
            if overlap > best_overlap:
                best_overlap = overlap
                matched_row_idx = row_idx

        if matched_row_idx is None or best_overlap <= 0:
            continue

        row_candidates.setdefault(matched_row_idx, []).append(file_name)

    row_images: dict[int, str] = {}
    for row_idx, candidates in row_candidates.items():
        raster_candidates = [name for name in candidates if not name.lower().endswith('.emf')]
        preferred = raster_candidates[-1] if raster_candidates else candidates[-1]
        row_images[row_idx] = preferred

    return row_images


def parse_catalogue_sheet(
    sheet: xlrd.sheet.Sheet,
    category: str,
    row_image_map: dict[int, str] | None = None,
    rendered_row_image_map: dict[int, str] | None = None,
) -> list[dict[str, Any]]:
    section_rows = build_section_rows(sheet)
    current_classification: str | None = None
    records: list[dict[str, Any]] = []
    row_image_map = row_image_map or {}
    rendered_row_image_map = rendered_row_image_map or {}

    for row_idx in range(4, sheet.nrows):
        title = as_text(sheet.cell_value(row_idx, 0))
        company_no = as_text(sheet.cell_value(row_idx, 2))
        product_name = as_text(sheet.cell_value(row_idx, 3))

        if row_idx in section_rows and title and not company_no and not product_name:
            current_classification = title
            continue

        oem_tokens = split_oem_tokens(sheet.cell_value(row_idx, 5))

        if not company_no or not product_name or not oem_tokens:
            continue

        for oem_no in oem_tokens:
            records.append({
                'companyNo': company_no,
                'oemNo': oem_no,
                'vehicleModel': normalize_multiline(sheet.cell_value(row_idx, 6)),
                'productName': product_name,
                'productImage': (
                    rendered_row_image_map.get(row_idx)
                    or (
                        f'extracted_images/Catalogue主要目录以此为准/{row_image_map[row_idx]}'
                        if row_idx in row_image_map
                        else None
                    )
                ),
                'supplier': None,
                'supplierNo': as_text(sheet.cell_value(row_idx, 8)),
                'productSpec': None,
                'productCategory': category,
                'productClassification': current_classification,
                'remarks': normalize_multiline(sheet.cell_value(row_idx, 7)),
                'updatedAt': datetime.now(),
            })

    return records


UPSERT_SQL = """
INSERT INTO "dim_crm_product" (
  "companyNo",
  "oemNo",
  "vehicleModel",
  "productName",
  "productImage",
  "supplier",
  "supplierNo",
  "productSpec",
  "productCategory",
  "productClassification",
  "remarks",
  "updatedAt"
) VALUES (
  %(companyNo)s,
  %(oemNo)s,
  %(vehicleModel)s,
  %(productName)s,
  %(productImage)s,
  %(supplier)s,
  %(supplierNo)s,
  %(productSpec)s,
  %(productCategory)s,
  %(productClassification)s,
  %(remarks)s,
  %(updatedAt)s
)
ON CONFLICT ("companyNo", "oemNo") DO UPDATE SET
  "companyNo" = EXCLUDED."companyNo",
  "oemNo" = EXCLUDED."oemNo",
  "vehicleModel" = EXCLUDED."vehicleModel",
  "productName" = EXCLUDED."productName",
  "productImage" = EXCLUDED."productImage",
  "supplier" = EXCLUDED."supplier",
  "supplierNo" = EXCLUDED."supplierNo",
  "productSpec" = EXCLUDED."productSpec",
  "productCategory" = EXCLUDED."productCategory",
  "productClassification" = EXCLUDED."productClassification",
  "remarks" = EXCLUDED."remarks",
  "updatedAt" = EXCLUDED."updatedAt";
"""


def import_records(database_url: str, records: list[dict[str, Any]], dry_run: bool) -> None:
    if dry_run:
        return

    parsed = urlsplit(database_url)
    normalized_url = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, '', parsed.fragment))

    with psycopg2.connect(normalized_url) as conn:
        with conn.cursor() as cur:
            for record in records:
                cur.execute(UPSERT_SQL, record)


def main() -> int:
    parser = argparse.ArgumentParser(description='Import catalogue products from the Excel workbook.')
    parser.add_argument('--excel', type=Path, default=DEFAULT_EXCEL, help='Path to the source .xls file.')
    parser.add_argument('--sheet', default=DEFAULT_SHEET, help='Worksheet name to import, or "all".')
    parser.add_argument('--limit', type=int, default=0, help='Limit the number of imported product rows.')
    parser.add_argument('--dry-run', action='store_true', help='Parse and print records without writing to the database.')
    args = parser.parse_args()

    load_env_file(BACKEND_DIR / '.env')

    if not args.excel.exists():
        print(f'Excel file not found: {args.excel}', file=sys.stderr)
        return 1

    database_url = os.environ.get('DATABASE_URL')
    if not database_url and not args.dry_run:
        print('DATABASE_URL is not set. Load backend/.env first.', file=sys.stderr)
        return 1

    workbook = xlrd.open_workbook(str(args.excel), formatting_info=True)
    sheet_image_segments = build_sheet_image_segments(workbook, DEFAULT_IMAGE_MANIFEST)
    rendered_row_image_maps = build_rendered_row_image_map(DEFAULT_RENDERED_IMAGE_MANIFEST)
    if args.sheet.lower() == 'all':
        selected_sheets = workbook.sheets()
    else:
        try:
            selected_sheets = [workbook.sheet_by_name(args.sheet)]
        except xlrd.biffh.XLRDError:
            print(f'Sheet not found: {args.sheet}', file=sys.stderr)
            return 1

    records: list[dict[str, Any]] = []
    sheet_stats: list[tuple[str, int, int, int]] = []
    for sheet in selected_sheets:
        category = sheet.name.strip() or sheet.name
        row_image_map = build_row_image_map(sheet, sheet_image_segments.get(sheet.name, []))
        rendered_row_image_map = rendered_row_image_maps.get(sheet.name, {})
        sheet_records = parse_catalogue_sheet(sheet, category, row_image_map, rendered_row_image_map)
        records.extend(sheet_records)
        sheet_stats.append((sheet.name, sheet.nrows, len(sheet_records), len(row_image_map), len(rendered_row_image_map)))

    if args.limit and args.limit > 0:
        records = records[: args.limit]

    print(f'sheet={args.sheet} parsed_products={len(records)} dry_run={args.dry_run}')
    print(f'manifest={DEFAULT_IMAGE_MANIFEST.exists()}')
    print(f'rendered_manifest={DEFAULT_RENDERED_IMAGE_MANIFEST.exists()}')
    for sheet_name, row_count, parsed_count, image_count, rendered_count in sheet_stats:
        print(f'  - sheet={sheet_name!r} rows={row_count} parsed_products={parsed_count} embedded_images={image_count} rendered_images={rendered_count}')

    for record in records[:10]:
        print({
            'companyNo': record['companyNo'],
            'productName': record['productName'],
            'oemNo': record['oemNo'],
            'productImage': record['productImage'],
            'productCategory': record['productCategory'],
            'productClassification': record['productClassification'],
            'supplierNo': record['supplierNo'],
            'remarks': record['remarks'],
        })

    import_records(database_url or '', records, args.dry_run)

    if not args.dry_run:
        print(f'imported_products={len(records)}')

    return 0


if __name__ == '__main__':
    raise SystemExit(main())
