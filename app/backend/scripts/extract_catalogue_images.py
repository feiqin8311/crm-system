#!/usr/bin/env python3
from __future__ import annotations

import argparse
import io
import json
import sys
import zipfile
from pathlib import Path
from typing import Any
from xml.etree import ElementTree as ET

import olefile


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_EXCEL = ROOT_DIR / 'data' / 'Catalogue主要目录以此为准.xls'
DEFAULT_OUTPUT_DIR = ROOT_DIR / 'data' / 'extracted_images' / 'Catalogue主要目录以此为准'

CELL_IMAGE_NS = {
    'etc': 'http://www.wps.cn/officeDocument/2017/etCustomData',
    'xdr': 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'rel': 'http://schemas.openxmlformats.org/package/2006/relationships',
}


def load_image_package(path: Path) -> zipfile.ZipFile:
    ole = olefile.OleFileIO(str(path))
    try:
        data = ole.openstream('ETCellImageData').read()
    finally:
        ole.close()

    image_zip = io.BytesIO(data)
    if not zipfile.is_zipfile(image_zip):
        raise ValueError('ETCellImageData is not a valid zip payload.')

    return zipfile.ZipFile(image_zip)


def parse_relationships(xml_text: str) -> dict[str, str]:
    root = ET.fromstring(xml_text)
    mapping: dict[str, str] = {}
    for node in root.findall('rel:Relationship', CELL_IMAGE_NS):
        rel_id = node.attrib.get('Id')
        target = node.attrib.get('Target')
        if rel_id and target:
            mapping[rel_id] = target
    return mapping


def parse_manifest(xml_text: str, rel_map: dict[str, str]) -> list[dict[str, Any]]:
    root = ET.fromstring(xml_text)
    items: list[dict[str, Any]] = []

    for index, cell_image in enumerate(root.findall('etc:cellImage', CELL_IMAGE_NS), start=1):
        pic = cell_image.find('xdr:pic', CELL_IMAGE_NS)
        if pic is None:
            continue

        c_nv_pr = pic.find('xdr:nvPicPr/xdr:cNvPr', CELL_IMAGE_NS)
        blip = pic.find('xdr:blipFill/a:blip', CELL_IMAGE_NS)
        xfrm = pic.find('xdr:spPr/a:xfrm', CELL_IMAGE_NS)
        offset = xfrm.find('a:off', CELL_IMAGE_NS) if xfrm is not None else None
        extent = xfrm.find('a:ext', CELL_IMAGE_NS) if xfrm is not None else None

        rel_id = blip.attrib.get(f'{{{CELL_IMAGE_NS["r"]}}}embed') if blip is not None else None
        target = rel_map.get(rel_id or '')
        file_name = Path(target).name if target else None

        items.append({
            'sequence': index,
            'relId': rel_id,
            'target': target,
            'fileName': file_name,
            'pictureId': c_nv_pr.attrib.get('id') if c_nv_pr is not None else None,
            'pictureName': c_nv_pr.attrib.get('name') if c_nv_pr is not None else None,
            'description': c_nv_pr.attrib.get('descr') if c_nv_pr is not None else None,
            'offsetX': int(offset.attrib.get('x', '0')) if offset is not None else None,
            'offsetY': int(offset.attrib.get('y', '0')) if offset is not None else None,
            'width': int(extent.attrib.get('cx', '0')) if extent is not None else None,
            'height': int(extent.attrib.get('cy', '0')) if extent is not None else None,
        })

    return items


def extract_images(excel_path: Path, output_dir: Path, overwrite: bool) -> tuple[int, list[dict[str, Any]]]:
    output_dir.mkdir(parents=True, exist_ok=True)

    with load_image_package(excel_path) as image_zip:
        rel_map = parse_relationships(image_zip.read('xl/_rels/cellImages.xml.rels').decode('utf-8'))
        manifest = parse_manifest(image_zip.read('xl/cellImages.xml').decode('utf-8'), rel_map)

        media_names = [name for name in image_zip.namelist() if name.startswith('xl/media/') and not name.endswith('/')]
        for name in media_names:
            destination = output_dir / Path(name).name
            if destination.exists() and not overwrite:
                continue
            destination.write_bytes(image_zip.read(name))

    manifest_path = output_dir / 'manifest.json'
    manifest_path.write_text(
        json.dumps(
            {
                'sourceFile': str(excel_path),
                'imageCount': len(media_names),
                'placementCount': len(manifest),
                'images': manifest,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding='utf-8',
    )

    return len(media_names), manifest


def main() -> int:
    parser = argparse.ArgumentParser(description='Extract embedded images from the WPS .xls catalogue.')
    parser.add_argument('--excel', type=Path, default=DEFAULT_EXCEL, help='Path to the source .xls file.')
    parser.add_argument('--output-dir', type=Path, default=DEFAULT_OUTPUT_DIR, help='Directory for extracted image files.')
    parser.add_argument('--overwrite', action='store_true', help='Overwrite existing image files.')
    args = parser.parse_args()

    if not args.excel.exists():
        print(f'Excel file not found: {args.excel}', file=sys.stderr)
        return 1

    image_count, manifest = extract_images(args.excel, args.output_dir, args.overwrite)
    print(f'excel={args.excel}')
    print(f'output_dir={args.output_dir}')
    print(f'extracted_images={image_count}')
    print(f'image_placements={len(manifest)}')

    for row in manifest[:10]:
        print({
            'sequence': row['sequence'],
            'fileName': row['fileName'],
            'relId': row['relId'],
            'offsetY': row['offsetY'],
            'description': row['description'],
        })

    return 0


if __name__ == '__main__':
    raise SystemExit(main())
