#!/usr/bin/env python3
"""Bump APP_VERSION in main.py using the project's versioning rule.

Rule (per project decision): minor and patch max out at 10.
  0.0.9  -> 0.0.10
  0.0.10 -> 0.1.0   (patch would exceed 10)
  0.9.10 -> 0.10.0
  0.10.10 -> 1.0.0  (release)
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

MAIN = Path(__file__).resolve().parent / "main.py"
VERSION_RE = re.compile(r'^(APP_VERSION\s*=\s*")([^"]+)(")', re.MULTILINE)
MAX_MINOR_PATCH = 10


def bump(version: str) -> str:
    base, sep, suffix = version.partition("-")
    parts = base.split(".")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise ValueError(f"Formato de versión no soportado: {version!r} (esperado X.Y.Z[-sufijo])")
    major, minor, patch = (int(p) for p in parts)
    for name, value in (("major", major), ("minor", minor), ("patch", patch)):
        if value < 0:
            raise ValueError(f"Componente negativo: {name}={value}")
    if minor > MAX_MINOR_PATCH or patch > MAX_MINOR_PATCH:
        raise ValueError(
            f"Versión fuera de regla (max minor/patch = {MAX_MINOR_PATCH}): {version!r}"
        )

    if patch < MAX_MINOR_PATCH:
        patch += 1
    elif minor < MAX_MINOR_PATCH:
        minor += 1
        patch = 0
    else:
        major += 1
        minor = 0
        patch = 0

    new_base = f"{major}.{minor}.{patch}"
    return f"{new_base}{sep}{suffix}" if sep else new_base


def main(argv: list[str]) -> int:
    text = MAIN.read_text(encoding="utf-8")
    match = VERSION_RE.search(text)
    if not match:
        print("No se encontró APP_VERSION en main.py", file=sys.stderr)
        return 1
    current = match.group(2)
    new = bump(current)
    if "--dry-run" in argv:
        print(f"{current} -> {new}")
        return 0
    MAIN.write_text(VERSION_RE.sub(rf"\g<1>{new}\g<3>", text, count=1), encoding="utf-8")
    print(new)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
