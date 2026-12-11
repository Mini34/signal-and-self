#!/usr/bin/env python3
"""Create deterministic gzip delivery copies of the workshop GLB models."""

from __future__ import annotations

import argparse
import gzip
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS = (
    ROOT / "workshop" / "quality-workshop.glb",
    ROOT / "workshop" / "models" / "ut-wind-converter-wide.glb",
)


def packed_bytes(source: bytes) -> bytes:
    return gzip.compress(source, compresslevel=9, mtime=0)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="verify each gzip copy round-trips to the exact source bytes",
    )
    args = parser.parse_args()

    for source_path in MODELS:
        packed_path = source_path.with_suffix(source_path.suffix + ".gz")
        source = source_path.read_bytes()
        if args.check:
            packed = packed_path.read_bytes()
            restored = gzip.decompress(packed)
            if restored != source:
                raise SystemExit(f"round-trip mismatch: {packed_path.relative_to(ROOT)}")
            print(f"OK {packed_path.relative_to(ROOT)} {len(packed)} bytes; exact source round-trip")
        else:
            packed_path.write_bytes(packed_bytes(source))
            print(f"Wrote {packed_path.relative_to(ROOT)} ({packed_path.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
