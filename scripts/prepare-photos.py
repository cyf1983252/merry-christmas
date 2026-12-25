#!/usr/bin/env python3
"""
Photo importer & optimizer for Merry Christmas 3D Tree.

Usage:
  python scripts/prepare-photos.py                 # scans raw-photos/ (or public/photos/)
  python scripts/prepare-photos.py "D:/our_photos" # imports & optimizes from any folder

Features:
  - Auto-fixes iPhone/Android EXIF orientation so portrait photos never rotate sideways
  - Resizes large photos to <= 960px and converts to lightweight JPEG/WebP (~60-120KB)
    for instant loading inside WeChat & mobile 4G/5G
  - Generates public/photos/manifest.json automatically
"""

import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw-photos"
OUT_DIR = ROOT / "public" / "photos"
SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".heic"}
MAX_EDGE = 960
MAX_EDGE_LARGE_SET = 760


def try_import_pillow():
    try:
        from PIL import Image, ImageOps
        return Image, ImageOps
    except ImportError:
        return None, None


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    if len(sys.argv) > 1:
        src_dir = Path(sys.argv[1]).expanduser().resolve()
    else:
        raw_files = [
            p for p in sorted(RAW_DIR.iterdir())
            if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
        ]
        src_dir = RAW_DIR if raw_files else OUT_DIR

    if not src_dir.exists():
        print(f"[Error] Source directory not found: {src_dir}")
        sys.exit(1)

    source_files = [
        p for p in sorted(src_dir.iterdir())
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    ]

    if not source_files:
        manifest_path = OUT_DIR / "manifest.json"
        manifest_path.write_text(json.dumps({"photos": []}, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[Info] No photos found in {src_dir}. Keeping artistic placeholders active.")
        return

    Image, ImageOps = try_import_pillow()
    in_place = src_dir.resolve() == OUT_DIR.resolve()

    # Clean old optimized files if importing from another directory
    if not in_place:
        for old in OUT_DIR.iterdir():
            if old.is_file() and old.suffix.lower() in SUPPORTED_EXTS:
                old.unlink()

    photos_manifest = []

    max_edge = MAX_EDGE_LARGE_SET if len(source_files) > 25 else MAX_EDGE
    jpeg_quality = 78 if len(source_files) > 25 else 84

    for idx, src in enumerate(source_files, start=1):
        stem = f"{idx:02d}"
        if Image is not None and ImageOps is not None:
            try:
                with Image.open(src) as img:
                    img = ImageOps.exif_transpose(img)
                    if img.mode not in ("RGB",):
                        img = img.convert("RGB")
                    img.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
                    out_name = f"{stem}.jpg"
                    out_path = OUT_DIR / out_name
                    img.save(out_path, format="JPEG", quality=jpeg_quality, optimize=True, progressive=True)
                    size_kb = out_path.stat().st_size / 1024
                    print(f"[OK] {src.name} -> public/photos/{out_name} ({img.width}x{img.height}, {size_kb:.0f} KB)")
                    photos_manifest.append({"url": f"./photos/{out_name}", "caption": "", "date": ""})
                    continue
            except Exception as exc:
                print(f"[Warn] Pillow failed on {src.name} ({exc}), copying raw file instead.")

        # Fallback: direct copy without re-encoding
        out_name = src.name if in_place else f"{stem}{src.suffix.lower()}"
        out_path = OUT_DIR / out_name
        if not in_place:
            shutil.copy2(src, out_path)
        print(f"[COPY] {src.name} -> public/photos/{out_name}")
        photos_manifest.append({"url": f"./photos/{out_name}", "caption": "", "date": ""})

    manifest_path = OUT_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps({"photos": photos_manifest}, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )
    print(f"\nDone! Wrote {len(photos_manifest)} photos to {manifest_path}")


if __name__ == "__main__":
    main()
