#!/usr/bin/env python3
from __future__ import annotations

from collections import deque
from pathlib import Path
from typing import Iterable

from PIL import Image

ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DIR = ROOT_DIR / 'data' / 'rendered_row_images' / 'Catalogue主要目录以此为准'


def is_foreground(pixel: tuple[int, int, int, int]) -> bool:
    r, g, b, a = pixel
    if a < 10:
        return False
    is_near_white = r >= 245 and g >= 245 and b >= 245
    is_grid_gray = abs(r - g) <= 6 and abs(g - b) <= 6 and r >= 180
    return not is_near_white and not is_grid_gray


def component_bboxes(img: Image.Image) -> list[tuple[int, int, int, int, int]]:
    width, height = img.size
    visited = bytearray(width * height)
    pixels = img.load()
    components: list[tuple[int, int, int, int, int]] = []

    def idx(x: int, y: int) -> int:
        return y * width + x

    for y in range(height):
        for x in range(width):
            flat = idx(x, y)
            if visited[flat]:
                continue
            visited[flat] = 1
            if not is_foreground(pixels[x, y]):
                continue

            queue = deque([(x, y)])
            min_x = max_x = x
            min_y = max_y = y
            area = 0

            while queue:
                cx, cy = queue.popleft()
                area += 1
                if cx < min_x:
                    min_x = cx
                if cx > max_x:
                    max_x = cx
                if cy < min_y:
                    min_y = cy
                if cy > max_y:
                    max_y = cy

                for ny in range(max(0, cy - 1), min(height, cy + 2)):
                    for nx in range(max(0, cx - 1), min(width, cx + 2)):
                        nflat = idx(nx, ny)
                        if visited[nflat]:
                            continue
                        visited[nflat] = 1
                        if is_foreground(pixels[nx, ny]):
                            queue.append((nx, ny))

            components.append((min_x, min_y, max_x, max_y, area))

    return components


def choose_crop_box(img: Image.Image) -> tuple[int, int, int, int] | None:
    width, height = img.size
    kept: list[tuple[int, int, int, int]] = []
    for min_x, min_y, max_x, max_y, area in component_bboxes(img):
        box_w = max_x - min_x + 1
        box_h = max_y - min_y + 1
        box_area = box_w * box_h
        fill_ratio = area / max(box_area, 1)

        is_thin_horizontal = box_w >= width * 0.9 and box_h <= 4
        is_thin_vertical = box_h >= height * 0.9 and box_w <= 4
        is_canvas_border = box_area >= width * height * 0.8 and fill_ratio <= 0.03
        is_tiny_noise = area < 24 and box_area < 80

        if is_thin_horizontal or is_thin_vertical or is_canvas_border or is_tiny_noise:
            continue
        kept.append((min_x, min_y, max_x, max_y))

    if not kept:
        return None

    min_x = min(box[0] for box in kept)
    min_y = min(box[1] for box in kept)
    max_x = max(box[2] for box in kept)
    max_y = max(box[3] for box in kept)

    padding = 8
    return (
        max(0, min_x - padding),
        max(0, min_y - padding),
        min(width, max_x + padding + 1),
        min(height, max_y + padding + 1),
    )


def crop_file(path: Path) -> bool:
    with Image.open(path) as source:
        img = source.convert('RGBA')
        box = choose_crop_box(img)
        if not box:
            return False
        if box == (0, 0, img.width, img.height):
            return False
        cropped = img.crop(box)
        cropped.save(path)
        return True


def iter_pngs(root: Path) -> Iterable[Path]:
    return root.rglob('*.png')


def main() -> int:
    root = DEFAULT_DIR
    total = 0
    cropped = 0
    for path in iter_pngs(root):
        total += 1
        if crop_file(path):
            cropped += 1
    print(f'root={root}')
    print(f'total_png={total}')
    print(f'cropped_png={cropped}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
