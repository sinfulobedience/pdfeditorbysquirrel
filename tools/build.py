"""Run after editing pdf_engine.py or native_text.py:  python tools/build.py"""
from pathlib import Path
from assets import pack

root = Path(__file__).resolve().parent.parent
pack(root / "vendor/engine/python.js", [root / "pdf_engine.py", root / "native_text.py"])
