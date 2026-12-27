"""Packs files into <script> files (a page opened from disk can load nothing else)."""
import base64, gzip, json, sys
from pathlib import Path


def pack(target, files, compress=True):
    lines = ["window.SquirrelAssets = window.SquirrelAssets || {};"]
    for f in map(Path, files):
        data = f.read_bytes()
        if compress:
            data = gzip.compress(data, 9, mtime=0)
        entry = {"gz": compress, "data": base64.b64encode(data).decode()}
        lines.append(f"window.SquirrelAssets[{json.dumps(f.name)}] = {json.dumps(entry)};")
    Path(target).write_text("\n".join(lines) + "\n", encoding="utf-8")
