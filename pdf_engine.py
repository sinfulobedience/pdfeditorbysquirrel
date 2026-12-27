"""
Squirrel.pdf — Python PyMuPDF Backend Engine (pdf_engine.py)
Provides true native PDF text/image/font inspection, permanent PDF stream redaction,
exact DeviceRGB color preservation (render_mode=0, zero stroke bleed),
recursive system + local ./fonts/ discovery with weight matching (100-900),
custom uploaded TTF/OTF vector embedding, rotation via morph, and Cyrillic export.
Runs in the browser through engine-worker.js (Pyodide). No server.
"""

from __future__ import annotations

import base64
import io
import math
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import pymupdf
except ImportError:
    import fitz as pymupdf  # Fallback for older PyMuPDF installs

try:
    from PIL import Image
except ImportError:
    Image = None

import native_text


# ---------------------------------------------------------------------------
# Cross-platform Unicode / Cyrillic TTF font discovery (exact + scanned)
# ---------------------------------------------------------------------------
_FONT_CANDIDATES: Dict[str, List[str]] = {
    "arial": [
        r"C:\Windows\Fonts\arial.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/msttcorefonts/Arial.ttf",
    ],
    "arial_bold": [
        r"C:\Windows\Fonts\arialbd.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/Library/Fonts/Arial Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/msttcorefonts/Arial_Bold.ttf",
    ],
    "arial_italic": [
        r"C:\Windows\Fonts\ariali.ttf",
        "/System/Library/Fonts/Supplemental/Arial Italic.ttf",
        "/Library/Fonts/Arial Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf",
        "/usr/share/fonts/truetype/msttcorefonts/Arial_Italic.ttf",
    ],
    "arial_bold_italic": [
        r"C:\Windows\Fonts\arialbi.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf",
        "/usr/share/fonts/truetype/msttcorefonts/Arial_Bold_Italic.ttf",
    ],
    "calibri": [
        r"C:\Windows\Fonts\calibri.ttf",
        "/Library/Fonts/Calibri.ttf",
        "/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf",
    ],
    "calibri_bold": [
        r"C:\Windows\Fonts\calibrib.ttf",
        "/Library/Fonts/Calibri Bold.ttf",
        "/usr/share/fonts/truetype/crosextra/Carlito-Bold.ttf",
    ],
    "calibri_italic": [
        r"C:\Windows\Fonts\calibrii.ttf",
        "/usr/share/fonts/truetype/crosextra/Carlito-Italic.ttf",
    ],
    "calibri_bold_italic": [
        r"C:\Windows\Fonts\calibriz.ttf",
        "/usr/share/fonts/truetype/crosextra/Carlito-BoldItalic.ttf",
    ],
    "segoe": [r"C:\Windows\Fonts\segoeui.ttf"],
    "segoe_bold": [r"C:\Windows\Fonts\segoeuib.ttf"],
    "segoe_italic": [r"C:\Windows\Fonts\segoeuii.ttf"],
    "segoe_bold_italic": [r"C:\Windows\Fonts\segoeuiz.ttf"],
    "verdana": [
        r"C:\Windows\Fonts\verdana.ttf",
        "/System/Library/Fonts/Supplemental/Verdana.ttf",
        "/usr/share/fonts/truetype/msttcorefonts/Verdana.ttf",
    ],
    "verdana_bold": [
        r"C:\Windows\Fonts\verdanab.ttf",
        "/System/Library/Fonts/Supplemental/Verdana Bold.ttf",
        "/usr/share/fonts/truetype/msttcorefonts/Verdana_Bold.ttf",
    ],
    "verdana_italic": [
        r"C:\Windows\Fonts\verdanai.ttf",
        "/System/Library/Fonts/Supplemental/Verdana Italic.ttf",
    ],
    "verdana_bold_italic": [
        r"C:\Windows\Fonts\verdanaz.ttf",
        "/System/Library/Fonts/Supplemental/Verdana Bold Italic.ttf",
    ],
    "tahoma": [
        r"C:\Windows\Fonts\tahoma.ttf",
        "/System/Library/Fonts/Supplemental/Tahoma.ttf",
    ],
    "tahoma_bold": [
        r"C:\Windows\Fonts\tahomabd.ttf",
        "/System/Library/Fonts/Supplemental/Tahoma Bold.ttf",
    ],
    "trebuchet": [
        r"C:\Windows\Fonts\trebuc.ttf",
        "/System/Library/Fonts/Supplemental/Trebuchet MS.ttf",
    ],
    "trebuchet_bold": [
        r"C:\Windows\Fonts\trebucbd.ttf",
        "/System/Library/Fonts/Supplemental/Trebuchet MS Bold.ttf",
    ],
    "roboto": [
        r"C:\Windows\Fonts\Roboto-Regular.ttf",
        "/Library/Fonts/Roboto-Regular.ttf",
        "/usr/share/fonts/truetype/roboto/Roboto-Regular.ttf",
        "/usr/share/fonts/truetype/roboto/unhinted/RobotoTTF/Roboto-Regular.ttf",
    ],
    "roboto_bold": [
        r"C:\Windows\Fonts\Roboto-Bold.ttf",
        "/Library/Fonts/Roboto-Bold.ttf",
        "/usr/share/fonts/truetype/roboto/Roboto-Bold.ttf",
        "/usr/share/fonts/truetype/roboto/unhinted/RobotoTTF/Roboto-Bold.ttf",
    ],
    "roboto_italic": [
        "/usr/share/fonts/truetype/roboto/Roboto-Italic.ttf",
    ],
    "dejavu_sans": ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"],
    "dejavu_sans_bold": ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"],
    "dejavu_sans_italic": ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf"],
    "dejavu_sans_bold_italic": ["/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf"],
    "noto_sans": ["/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"],
    "noto_sans_bold": ["/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"],
    "sans": [
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\calibri.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSans.ttf",
    ],
    "sans_bold": [
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\calibrib.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/Library/Fonts/Arial Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    ],
    "sans_italic": [
        r"C:\Windows\Fonts\ariali.ttf",
        r"C:\Windows\Fonts\segoeuii.ttf",
        "/System/Library/Fonts/Supplemental/Arial Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansOblique.ttf",
    ],
    "sans_bold_italic": [
        r"C:\Windows\Fonts\arialbi.ttf",
        r"C:\Windows\Fonts\segoeuiz.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf",
    ],
    "times": [
        r"C:\Windows\Fonts\times.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
        "/usr/share/fonts/truetype/msttcorefonts/Times_New_Roman.ttf",
    ],
    "times_bold": [
        r"C:\Windows\Fonts\timesbd.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
    ],
    "times_italic": [
        r"C:\Windows\Fonts\timesi.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
    ],
    "times_bold_italic": [
        r"C:\Windows\Fonts\timesbi.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman Bold Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf",
    ],
    "georgia": [
        r"C:\Windows\Fonts\georgia.ttf",
        "/System/Library/Fonts/Supplemental/Georgia.ttf",
    ],
    "georgia_bold": [
        r"C:\Windows\Fonts\georgiab.ttf",
        "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
    ],
    "georgia_italic": [
        r"C:\Windows\Fonts\georgiai.ttf",
        "/System/Library/Fonts/Supplemental/Georgia Italic.ttf",
    ],
    "georgia_bold_italic": [
        r"C:\Windows\Fonts\georgiaz.ttf",
        "/System/Library/Fonts/Supplemental/Georgia Bold Italic.ttf",
    ],
    "cambria": [
        r"C:\Windows\Fonts\cambria.ttc",
        "/usr/share/fonts/truetype/crosextra/Caladea-Regular.ttf",
    ],
    "cambria_bold": [
        r"C:\Windows\Fonts\cambriab.ttf",
        "/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf",
    ],
    "cambria_italic": [
        r"C:\Windows\Fonts\cambriai.ttf",
        "/usr/share/fonts/truetype/crosextra/Caladea-Italic.ttf",
    ],
    "garamond": [
        r"C:\Windows\Fonts\GARA.TTF",
        "/System/Library/Fonts/Supplemental/Garamond.ttf",
    ],
    "garamond_bold": [r"C:\Windows\Fonts\GARABD.TTF"],
    "garamond_italic": [r"C:\Windows\Fonts\GARAIT.TTF"],
    "dejavu_serif": ["/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"],
    "dejavu_serif_bold": ["/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"],
    "dejavu_serif_italic": ["/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf"],
    "serif": [
        r"C:\Windows\Fonts\times.ttf",
        r"C:\Windows\Fonts\georgia.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman.ttf",
        "/System/Library/Fonts/Supplemental/Georgia.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
    ],
    "serif_bold": [
        r"C:\Windows\Fonts\timesbd.ttf",
        r"C:\Windows\Fonts\georgiab.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
    ],
    "serif_italic": [
        r"C:\Windows\Fonts\timesi.ttf",
        r"C:\Windows\Fonts\georgiai.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf",
    ],
    "serif_bold_italic": [
        r"C:\Windows\Fonts\timesbi.ttf",
        r"C:\Windows\Fonts\georgiaz.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman Bold Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-BoldItalic.ttf",
    ],
    "consolas": [r"C:\Windows\Fonts\consola.ttf"],
    "consolas_bold": [r"C:\Windows\Fonts\consolab.ttf"],
    "consolas_italic": [r"C:\Windows\Fonts\consolai.ttf"],
    "dejavu_mono": ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"],
    "dejavu_mono_bold": ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"],
    "mono": [
        r"C:\Windows\Fonts\cour.ttf",
        r"C:\Windows\Fonts\consola.ttf",
        "/System/Library/Fonts/Supplemental/Courier New.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    ],
    "mono_bold": [
        r"C:\Windows\Fonts\courbd.ttf",
        r"C:\Windows\Fonts\consolab.ttf",
        "/System/Library/Fonts/Supplemental/Courier New Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
    ],
    "mono_italic": [
        r"C:\Windows\Fonts\couri.ttf",
        "/System/Library/Fonts/Supplemental/Courier New Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Italic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Oblique.ttf",
    ],
    "mono_bold_italic": [
        r"C:\Windows\Fonts\courbi.ttf",
        "/System/Library/Fonts/Supplemental/Courier New Bold Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-BoldItalic.ttf",
    ],
}

_KNOWN_FONT_MAP = [
    ("timesnewroman", "Times New Roman"),
    ("times-roman", "Times New Roman"),
    ("timesroman", "Times New Roman"),
    ("times", "Times New Roman"),
    ("helveticaneue", "Helvetica Neue"),
    ("helvetica", "Helvetica"),
    ("arial", "Arial"),
    ("calibri", "Calibri"),
    ("cambria", "Cambria"),
    ("georgia", "Georgia"),
    ("verdana", "Verdana"),
    ("tahoma", "Tahoma"),
    ("trebuchet", "Trebuchet MS"),
    ("segoeui", "Segoe UI"),
    ("couriernew", "Courier New"),
    ("courier", "Courier New"),
    ("consolas", "Consolas"),
    ("menlo", "Menlo"),
    ("dejavusansmono", "DejaVu Sans Mono"),
    ("dejavuserif", "DejaVu Serif"),
    ("dejavusans", "DejaVu Sans"),
    ("liberationsans", "Liberation Sans"),
    ("liberationserif", "Liberation Serif"),
    ("liberationmono", "Liberation Mono"),
    ("notosansmono", "Noto Sans Mono"),
    ("notosans", "Noto Sans"),
    ("notoserif", "Noto Serif"),
    ("opensans", "Open Sans"),
    ("ptsans", "PT Sans"),
    ("ptserif", "PT Serif"),
    ("ptmono", "PT Mono"),
    ("robotoslab", "Roboto Slab"),
    ("robotomono", "Roboto Mono"),
    ("roboto", "Roboto"),
    ("montserrat", "Montserrat"),
    ("manrope", "Manrope"),
    ("golostext", "Golos Text"),
    ("onest", "Onest"),
    ("geologica", "Geologica"),
    ("lato", "Lato"),
    ("inter", "Inter"),
    ("merriweather", "Merriweather"),
    ("sourcesanspro", "Source Sans 3"),
    ("sourcesans3", "Source Sans 3"),
    ("sourcesans", "Source Sans 3"),
    ("sourceserifpro", "Source Serif 4"),
    ("sourceserif4", "Source Serif 4"),
    ("sourcecodepro", "Source Code Pro"),
    ("firasans", "Fira Sans"),
    ("firacode", "Fira Code"),
    ("worksans", "Work Sans"),
    ("poppins", "Poppins"),
    ("mulish", "Mulish"),
    ("nunito", "Nunito"),
    ("rubik", "Rubik"),
    ("ubuntu", "Ubuntu"),
    ("raleway", "Raleway"),
    ("oswald", "Oswald"),
    ("unbounded", "Unbounded"),
    ("commissioner", "Commissioner"),
    ("exo2", "Exo 2"),
    ("jost", "Jost"),
    ("tenorsans", "Tenor Sans"),
    ("ibmplexsans", "IBM Plex Sans"),
    ("ibmplexserif", "IBM Plex Serif"),
    ("ibmplexmono", "IBM Plex Mono"),
    ("jetbrainsmono", "JetBrains Mono"),
    ("anonymouspro", "Anonymous Pro"),
    ("cormorantgaramond", "Cormorant Garamond"),
    ("ebgaramond", "EB Garamond"),
    ("garamond", "Garamond"),
    ("palatino", "Palatino"),
    ("playfairdisplay", "Playfair Display"),
    ("librebaskerville", "Libre Baskerville"),
    ("lora", "Lora"),
    ("spectral", "Spectral"),
    ("bitter", "Bitter"),
    ("literata", "Literata"),
    ("vollkorn", "Vollkorn"),
    ("alegreya", "Alegreya"),
    ("comfortaa", "Comfortaa"),
    ("russoone", "Russo One"),
    ("yesevaone", "Yeseva One"),
    ("forum", "Forum"),
    ("caveat", "Caveat"),
    ("marckscript", "Marck Script"),
    ("badscript", "Bad Script"),
    ("pacifico", "Pacifico"),
    ("neucha", "Neucha"),
]

_MAX_EMBEDDED_FONT_BYTES = 3 * 1024 * 1024
_MAX_EMBEDDED_FONTS_PER_PAGE = 24
_SYSTEM_FONT_INDEX: Optional[List[Dict[str, Any]]] = None


def _weight_and_italic_from_name(name_low: str) -> Tuple[int, bool]:
    italic = bool(re.search(r"italic|oblique|\bit\b|bd_it|z$", name_low))
    if "thin" in name_low or "hairline" in name_low:
        w = 100
    elif "extralight" in name_low or "ultralight" in name_low:
        w = 200
    elif "light" in name_low:
        w = 300
    elif "medium" in name_low:
        w = 500
    elif "semibold" in name_low or "demibold" in name_low or "demi" in name_low:
        w = 600
    elif "extrabold" in name_low or "ultrabold" in name_low:
        w = 800
    elif "black" in name_low or "heavy" in name_low:
        w = 900
    elif "bold" in name_low or re.search(r"[-_]bd\b|bd\.(ttf|otf)$", name_low):
        w = 700
    else:
        w = 400
    return w, italic


def _get_system_font_index() -> List[Dict[str, Any]]:
    global _SYSTEM_FONT_INDEX
    if _SYSTEM_FONT_INDEX is not None:
        return _SYSTEM_FONT_INDEX

    entries: List[Dict[str, Any]] = []
    search_dirs: List[Path] = [
        Path(__file__).resolve().parent / "fonts",
        Path(r"C:\Windows\Fonts"),
        Path("/System/Library/Fonts"),
        Path("/Library/Fonts"),
        Path.home() / "Library" / "Fonts",
        Path("/usr/share/fonts"),
        Path("/usr/local/share/fonts"),
        Path.home() / ".local" / "share" / "fonts",
    ]
    seen_paths = set()
    for base in search_dirs:
        if not base.is_dir():
            continue
        is_local = base.name == "fonts" and base.parent == Path(__file__).resolve().parent
        try:
            for root, _, files in os.walk(str(base)):
                for fn in files:
                    low = fn.lower()
                    if not (low.endswith(".ttf") or low.endswith(".otf")):
                        continue
                    full = os.path.join(root, fn)
                    if full in seen_paths:
                        continue
                    seen_paths.add(full)
                    stem = re.sub(r"\.(ttf|otf)$", "", low)
                    compact = re.sub(r"[\s_-]+", "", stem)
                    w, it = _weight_and_italic_from_name(stem)
                    entries.append({
                        "path": full,
                        "stem": stem,
                        "compact": compact,
                        "weight": w,
                        "italic": it,
                        "local": is_local,
                    })
        except Exception:
            continue

    _SYSTEM_FONT_INDEX = entries
    return entries


def _find_scanned_font_file(family: str, target_weight: int, italic: bool) -> Optional[str]:
    fam_compact = re.sub(r"[\s_-]+", "", (family or "").lower())
    if len(fam_compact) < 3:
        return None

    best_path = None
    best_score = -10_000
    for ent in _get_system_font_index():
        c = ent["compact"]
        if fam_compact not in c:
            continue
        # Prefer exact family prefix & local ./fonts/ folder & matching italic & closest weight
        score = 0
        if c.startswith(fam_compact):
            score += 40
        if ent["local"]:
            score += 25
        # Avoid matching e.g. "roboto" inside "robotoslab" or "robotomono"
        if fam_compact == "roboto" and ("slab" in c or "mono" in c):
            score -= 60
        if fam_compact == "inter" and "italic" not in fam_compact and "tight" in c:
            score -= 20
        if ent["italic"] == italic:
            score += 50
        else:
            score -= 35
        score -= abs(ent["weight"] - target_weight) // 10
        if score > best_score:
            best_score = score
            best_path = ent["path"]

    return best_path if best_score > 0 else None


def _clean_pdf_font_name(raw_name: str, flags: int = 0) -> Tuple[str, str, bool, bool, int]:
    raw = (raw_name or "").strip()
    stripped = re.sub(r"^[A-Z]{6}\+", "", raw)
    low = stripped.lower()
    compact = re.sub(r"[\s_-]+", "", low)

    bold = bool(flags & 16) or bool(re.search(r"bold|black|heavy|semibold|demi|extrabold|ultrabold", low))
    italic = bool(flags & 2) or bool(re.search(r"italic|oblique", low))

    weight = 400
    if "thin" in low:
        weight = 100
    elif "extralight" in low or "ultralight" in low:
        weight = 200
    elif "light" in low:
        weight = 300
    elif "medium" in low:
        weight = 500
    elif "semibold" in low or "demibold" in low or "demi" in low:
        weight = 600
    elif "extrabold" in low or "ultrabold" in low:
        weight = 800
    elif "black" in low or "heavy" in low:
        weight = 900
    elif bold:
        weight = 700

    is_mono = bool(flags & 8) or bool(re.search(r"courier|mono|consolas|menlo|fixed|fira\s*code|jetbrains|anonymous", low))
    is_serif = (not is_mono) and (
        bool(flags & 4)
        or bool(re.search(r"times|serif|georgia|garamond|palatino|cambria|minion|baskerville|merriweather|caladea|charter|bookman|lora|spectral|bitter|literata|vollkorn|alegreya", low))
    )
    category = "mono" if is_mono else ("serif" if is_serif else "sans")

    family = ""
    for needle, display in _KNOWN_FONT_MAP:
        if needle in compact:
            family = display
            break

    if not family:
        base = stripped.split(",")[0]
        base = re.sub(r"[-_ ]?(BoldItalic|BoldOblique|Regular|Roman|Medium|SemiBold|DemiBold|ExtraBold|UltraBold|Bold|Italic|Oblique|Light|Thin|Black|Heavy|Book|PSMT|MT|PS)$", "", base, flags=re.IGNORECASE)
        base = re.sub(r"[-_ ]?(BoldItalic|BoldOblique|Bold|Italic|Oblique)$", "", base, flags=re.IGNORECASE)
        base = base.strip(" -_,")
        if base:
            if " " not in base and re.search(r"[a-z][A-Z]", base):
                base = re.sub(r"([a-z])([A-Z])", r"\1 \2", base)
            family = base
        else:
            family = "Courier New" if is_mono else ("Times New Roman" if is_serif else "Arial")

    return family, category, bold, italic, weight


def find_font_file(style_key: str, fallback_category: str = "sans") -> Optional[str]:
    for path in _FONT_CANDIDATES.get(style_key, []):
        if os.path.isfile(path):
            return path
    for path in _FONT_CANDIDATES.get(fallback_category, []):
        if os.path.isfile(path):
            return path
    for path in _FONT_CANDIDATES.get("sans", []):
        if os.path.isfile(path):
            return path
    return None


def get_primary_cyrillic_font_name() -> str:
    p = find_font_file("sans")
    return os.path.basename(p) if p else "built-in Base14"


def get_engine_version() -> str:
    return getattr(pymupdf, "VersionBind", getattr(pymupdf, "__version__", "unknown"))


def _resolve_font_params(
    family: str,
    bold: bool,
    italic: bool,
    category: str = "sans",
    weight: int = 400,
) -> Tuple[str, Optional[str]]:
    target_w = int(weight) if weight else (700 if bold else 400)
    is_bold = bool(bold) or target_w >= 600

    # 1) Try recursive system/local ./fonts/ scan for exact family (covers Google Fonts installed locally!)
    scanned = _find_scanned_font_file(family, target_w, italic)
    if scanned:
        safe_key = re.sub(r"[^a-zA-Z0-9]+", "_", f"{family}_{target_w}_{'i' if italic else 'n'}").strip("_")
        return f"sq_sc_{safe_key}", scanned

    # 2) Known cross-platform candidate paths
    fam_l = re.sub(r"[\s_-]+", "", (family or "").lower())
    suffix = ""
    if is_bold and italic:
        suffix = "_bold_italic"
    elif is_bold:
        suffix = "_bold"
    elif italic:
        suffix = "_italic"

    prefix_candidates: List[str] = []
    if "consolas" in fam_l:
        prefix_candidates.append("consolas")
    if "dejavusansmono" in fam_l:
        prefix_candidates.append("dejavu_mono")
    if "courier" in fam_l or "mono" in fam_l or category == "mono":
        prefix_candidates.append("mono")
        base = "cour"
        cat_key = "mono"
    elif "georgia" in fam_l:
        prefix_candidates.extend(["georgia", "serif"])
        base = "tiro"
        cat_key = "serif"
    elif "cambria" in fam_l or "caladea" in fam_l:
        prefix_candidates.extend(["cambria", "serif"])
        base = "tiro"
        cat_key = "serif"
    elif "garamond" in fam_l:
        prefix_candidates.extend(["garamond", "serif"])
        base = "tiro"
        cat_key = "serif"
    elif "dejavuserif" in fam_l:
        prefix_candidates.extend(["dejavu_serif", "serif"])
        base = "tiro"
        cat_key = "serif"
    elif "times" in fam_l or "serif" in fam_l or "palatino" in fam_l or "baskerville" in fam_l or category == "serif":
        prefix_candidates.extend(["times", "serif"])
        base = "tiro"
        cat_key = "serif"
    else:
        if "calibri" in fam_l or "carlito" in fam_l:
            prefix_candidates.append("calibri")
        elif "segoe" in fam_l:
            prefix_candidates.append("segoe")
        elif "verdana" in fam_l:
            prefix_candidates.append("verdana")
        elif "tahoma" in fam_l:
            prefix_candidates.append("tahoma")
        elif "trebuchet" in fam_l:
            prefix_candidates.append("trebuchet")
        elif "roboto" in fam_l:
            prefix_candidates.append("roboto")
        elif "dejavusans" in fam_l:
            prefix_candidates.append("dejavu_sans")
        elif "notosans" in fam_l:
            prefix_candidates.append("noto_sans")
        prefix_candidates.extend(["arial", "sans"])
        base = "helv"
        cat_key = "sans"

    for pref in prefix_candidates:
        key = pref + suffix
        for path in _FONT_CANDIDATES.get(key, []):
            if os.path.isfile(path):
                return f"sq_{key}", path
        if suffix and pref != cat_key:
            continue

    fallback_key = cat_key + suffix
    font_path = find_font_file(fallback_key, cat_key)
    if font_path:
        return f"sq_{fallback_key}", font_path
    return base, None


def _extract_page_fonts(
    doc: Any,
    page: Any,
    include_base64: bool = True,
) -> Tuple[Dict[str, Dict[str, Any]], Dict[str, Dict[str, Any]], Dict[int, Tuple[str, bytes]]]:
    fonts_payload: Dict[str, Dict[str, Any]] = {}
    font_lookup_by_name: Dict[str, Dict[str, Any]] = {}
    font_buffers_by_xref: Dict[int, Tuple[str, bytes]] = {}
    count = 0

    try:
        font_list = page.get_fonts(full=True)
    except Exception:
        return fonts_payload, font_lookup_by_name, font_buffers_by_xref

    for finfo in font_list:
        try:
            xref = int(finfo[0])
            basefont = str(finfo[3] or "")
            resname = str(finfo[4] or "")
        except Exception:
            continue

        clean_fam, cat, bold, italic, weight = _clean_pdf_font_name(basefont)
        meta: Dict[str, Any] = {
            "xref": xref,
            "rawName": basefont,
            "family": clean_fam,
            "category": cat,
            "bold": bold,
            "italic": italic,
            "weight": weight,
            "fontKey": None,
        }

        if xref > 0 and count < _MAX_EMBEDDED_FONTS_PER_PAGE:
            try:
                extracted = doc.extract_font(xref)
                if extracted and len(extracted) >= 4:
                    _, ext, _, buf = extracted[0], str(extracted[1] or "").lower(), extracted[2], extracted[3]
                    full = native_text.find_full_font(basefont, exact_only=True)
                    if full and full.lower().endswith((".ttf", ".otf")):
                        ext, buf = full[-3:].lower(), Path(full).read_bytes()
                    if buf and ext in ("ttf", "otf") and len(buf) <= _MAX_EMBEDDED_FONT_BYTES:
                        font_key = f"f{xref}"
                        meta["fontKey"] = font_key
                        font_buffers_by_xref[xref] = (ext, bytes(buf))
                        if include_base64 and font_key not in fonts_payload:
                            mime = "font/otf" if ext == "otf" else "font/ttf"
                            fonts_payload[font_key] = {
                                "fontKey": font_key,
                                "xref": xref,
                                "rawName": basefont,
                                "family": clean_fam,
                                "category": cat,
                                "bold": bold,
                                "italic": italic,
                                "weight": weight,
                                "ext": ext,
                                "mime": mime,
                                "base64": base64.b64encode(buf).decode("ascii"),
                            }
                        count += 1
            except Exception:
                pass

        for k in (basefont, re.sub(r"^[A-Z]{6}\+", "", basefont), resname):
            if k:
                font_lookup_by_name[k] = meta

    return fonts_payload, font_lookup_by_name, font_buffers_by_xref


def _font_buffer_supports_text(buf: bytes, text: str) -> bool:
    try:
        fobj = pymupdf.Font(fontbuffer=buf)
        for ch in text:
            if ch.isspace():
                continue
            if fobj.has_glyph(ord(ch)) == 0:
                return False
        return True
    except Exception:
        return False


# ---------------------------------------------------------------------------
# Color & Data URI helpers (clean DeviceRGB, near-black/white snapping)
# ---------------------------------------------------------------------------
def _normalize_rgb_255(r: int, g: int, b: int, is_bg: bool = False) -> Tuple[int, int, int]:
    chroma = max(r, g, b) - min(r, g, b)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    if is_bg:
        if lum >= 246 and chroma <= 8:
            return (255, 255, 255)
        if lum <= 14 and chroma <= 10:
            return (0, 0, 0)
        if chroma <= 5:
            v = int(round((r + g + b) / 3.0))
            return (v, v, v)
        return (r, g, b)
    if lum <= 22 and chroma <= 14:
        return (0, 0, 0)
    if lum >= 242 and chroma <= 10:
        return (255, 255, 255)
    if chroma <= 10:
        v = int(round(lum))
        return (v, v, v)
    return (r, g, b)


def _int_color_to_hex(color_int: int) -> str:
    r = (color_int >> 16) & 255
    g = (color_int >> 8) & 255
    b = color_int & 255
    r, g, b = _normalize_rgb_255(r, g, b, is_bg=False)
    return f"#{r:02x}{g:02x}{b:02x}"


def _hex_to_rgb01(
    hex_str: Optional[str],
    default: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    is_bg: bool = False,
) -> Tuple[float, float, float]:
    if not hex_str or not isinstance(hex_str, str):
        return default
    clean = hex_str.strip().lstrip("#")
    if clean.lower() == "transparent" or len(clean) < 3:
        return default
    if len(clean) == 3:
        clean = "".join(ch * 2 for ch in clean)
    try:
        r = int(clean[0:2], 16)
        g = int(clean[2:4], 16)
        b = int(clean[4:6], 16)
        r, g, b = _normalize_rgb_255(r, g, b, is_bg=is_bg)
        return (r / 255.0, g / 255.0, b / 255.0)
    except ValueError:
        return default


def _decode_data_url(data_url: str) -> bytes:
    if "," in data_url:
        _, b64 = data_url.split(",", 1)
    else:
        b64 = data_url
    return base64.b64decode(b64)


def _safe_remove_rotation(page: Any) -> None:
    if getattr(page, "rotation", 0) % 360 != 0:
        if hasattr(page, "remove_rotation"):
            try:
                page.remove_rotation()
            except Exception:
                pass


# ---------------------------------------------------------------------------
# 1. Inspect PDF Page (Text Blocks + Embedded Fonts + Embedded Raster Images)
# ---------------------------------------------------------------------------
def _span_font_info(span: Dict[str, Any], font_lookup: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    raw_name = str(span.get("font", "") or "")
    flags = int(span.get("flags", 0) or 0)
    fam, cat, bold, italic, weight = _clean_pdf_font_name(raw_name, flags)
    matched = font_lookup.get(raw_name) or font_lookup.get(re.sub(r"^[A-Z]{6}\+", "", raw_name))
    return {
        "rawFontName": re.sub(r"^[A-Z]{6}\+", "", raw_name),
        "fontFamily": fam,
        "fontCategory": cat,
        "bold": bold,
        "italic": italic,
        "fontWeight": weight,
        "fontKey": matched.get("fontKey") if matched else None,
        "fontXref": matched.get("xref") if matched else None,
    }


def inspect_pdf_page(pdf_bytes: bytes, page_index: int, mode: str = "lines") -> Dict[str, Any]:
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        if page_index < 0 or page_index >= len(doc):
            raise ValueError(f"Invalid page_index: {page_index}")

        work = pymupdf.open()
        work.insert_pdf(doc, from_page=page_index, to_page=page_index)
        page = work[0]
        _safe_remove_rotation(page)
        rect = page.rect

        fonts_payload, font_lookup, _ = _extract_page_fonts(work, page, include_base64=True)

        text_blocks: List[Dict[str, Any]] = []
        raw_dict = page.get_text("dict")
        for b in raw_dict.get("blocks", []):
            for ln in b.get("lines", []):
                for s in ln.get("spans", []):
                    s["font"] = native_text.real_name(work, s.get("font", ""))
        seq = 1

        for block in raw_dict.get("blocks", []):
            if block.get("type") != 0:
                continue
            lines = block.get("lines", [])
            if not lines:
                continue

            if mode == "blocks":
                all_spans = [s for ln in lines for s in ln.get("spans", []) if s.get("text", "").strip()]
                if not all_spans:
                    continue
                b_rect = pymupdf.Rect(block["bbox"])
                first_span = all_spans[0]
                finfo = _span_font_info(first_span, font_lookup)
                joined_lines = []
                baselines = []
                for ln in lines:
                    lt = "".join(sp.get("text", "") for sp in ln.get("spans", []))
                    if lt.strip():
                        joined_lines.append(lt)
                        first_ln_sp = next((s for s in ln.get("spans", []) if s.get("text", "").strip()), None)
                        if first_ln_sp and first_ln_sp.get("origin"):
                            baselines.append(float(first_ln_sp["origin"][1]))
                text_str = "\n".join(joined_lines)
                if not text_str.strip():
                    continue
                fsize = round(float(first_span.get("size", 12.0)), 1)
                lh = 1.2
                if len(baselines) >= 2 and fsize > 0:
                    deltas = [baselines[i + 1] - baselines[i] for i in range(len(baselines) - 1) if baselines[i + 1] > baselines[i]]
                    if deltas:
                        avg_d = sum(deltas) / len(deltas)
                        lh = round(max(0.9, min(2.4, avg_d / fsize)), 2)

                text_blocks.append({
                    "id": f"tb-py-{page_index}-{seq}",
                    "text": text_str,
                    "x": round(max(0.0, b_rect.x0), 2),
                    "y": round(max(0.0, b_rect.y0), 2),
                    "w": round(max(8.0, b_rect.width + 2), 2),
                    "h": round(max(8.0, b_rect.height), 2),
                    "fontSize": fsize,
                    "lineHeight": lh,
                    "color": _int_color_to_hex(int(first_span.get("color", 0))),
                    "rotation": 0,
                    "ascent": round(float(first_span.get("ascender", 0.84) or 0.84), 3),
                    **finfo,
                })
                seq += 1
            elif mode == "words":
                for ln in lines:
                    for sp in ln.get("spans", []):
                        txt = sp.get("text", "")
                        if not txt.strip():
                            continue
                        sr = pymupdf.Rect(sp["bbox"])
                        finfo = _span_font_info(sp, font_lookup)
                        text_blocks.append({
                            "id": f"tb-py-{page_index}-{seq}",
                            "text": txt,
                            "x": round(max(0.0, sr.x0), 2),
                            "y": round(max(0.0, sr.y0), 2),
                            "w": round(max(8.0, sr.width + 2), 2),
                            "h": round(max(8.0, sr.height), 2),
                            "fontSize": round(float(sp.get("size", 12.0)), 1),
                            "lineHeight": 1.0,
                            "color": _int_color_to_hex(int(sp.get("color", 0))),
                            "rotation": 0,
                            "ascent": round(float(sp.get("ascender", 0.84) or 0.84), 3),
                            **finfo,
                        })
                        seq += 1
            else:
                for ln in lines:
                    spans = [sp for sp in ln.get("spans", []) if sp.get("text", "")]
                    txt = "".join(sp.get("text", "") for sp in spans)
                    if not txt.strip():
                        continue
                    lr = pymupdf.Rect(ln["bbox"])
                    first_span = next((s for s in spans if s.get("text", "").strip()), spans[0])
                    finfo = _span_font_info(first_span, font_lookup)
                    dir_vec = ln.get("dir", (1.0, 0.0))
                    ang = round(math.degrees(math.atan2(dir_vec[1], dir_vec[0])))
                    if abs(ang) < 2:
                        ang = 0
                    text_blocks.append({
                        "id": f"tb-py-{page_index}-{seq}",
                        "text": txt,
                        "x": round(max(0.0, lr.x0), 2),
                        "y": round(max(0.0, lr.y0), 2),
                        "w": round(max(8.0, lr.width + 2), 2),
                        "h": round(max(8.0, lr.height), 2),
                        "fontSize": round(float(first_span.get("size", 12.0)), 1),
                        "lineHeight": 1.0,
                        "color": _int_color_to_hex(int(first_span.get("color", 0))),
                        "rotation": ang,
                        "ascent": round(float(first_span.get("ascender", 0.84) or 0.84), 3),
                        **finfo,
                    })
                    seq += 1

        pdf_images: List[Dict[str, Any]] = []
        img_seq = 1
        seen_keys = set()
        for img_info in page.get_images(full=True):
            xref = img_info[0]
            try:
                rects = page.get_image_rects(xref)
            except Exception:
                continue
            if not rects:
                continue

            data_url = None
            try:
                pix = pymupdf.Pixmap(work, xref)
                if pix.n - pix.alpha > 3:
                    pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
                png_bytes = pix.tobytes("png")
                if Image is not None and (pix.width > 1200 or pix.height > 1200):
                    im = Image.open(io.BytesIO(png_bytes))
                    im.thumbnail((1200, 1200))
                    buf = io.BytesIO()
                    im.save(buf, format="PNG")
                    png_bytes = buf.getvalue()
                data_url = "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")
            except Exception:
                continue

            for r in rects:
                if r.width < 14 or r.height < 14:
                    continue
                if r.x1 < 0 or r.y1 < 0 or r.x0 > rect.width or r.y0 > rect.height:
                    continue
                dedupe_key = (xref, round(r.x0), round(r.y0), round(r.width), round(r.height))
                if dedupe_key in seen_keys:
                    continue
                seen_keys.add(dedupe_key)
                pdf_images.append({
                    "id": f"pi-{page_index}-{img_seq}",
                    "xref": xref,
                    "x": round(max(0.0, r.x0), 2),
                    "y": round(max(0.0, r.y0), 2),
                    "w": round(r.width, 2),
                    "h": round(r.height, 2),
                    "dataUrl": data_url,
                })
                img_seq += 1

        work.close()
        return {
            "ok": True,
            "width": round(rect.width, 2),
            "height": round(rect.height, 2),
            "fonts": fonts_payload,
            "textBlocks": text_blocks,
            "pdfImages": pdf_images,
        }
    finally:
        doc.close()


# ---------------------------------------------------------------------------
# 2. Apply Edits & Export True Vector PDF
# ---------------------------------------------------------------------------
def _apply_page_edits(
    page: Any,
    edits: Dict[str, Any],
    src_font_buffers: Optional[Dict[int, Tuple[str, bytes]]] = None,
    custom_font_buffers: Optional[Dict[str, bytes]] = None,
    warnings: Optional[set] = None,
) -> None:
    text_blocks = edits.get("textBlocks") or []
    pdf_images = edits.get("pdfImages") or []
    objects = edits.get("objects") or []
    src_font_buffers = src_font_buffers or {}
    custom_font_buffers = custom_font_buffers or {}

    warnings = set() if warnings is None else warnings
    text_blocks = native_text.apply_text_edits(page, text_blocks, warnings)

    # Step A: True PDF stream redaction with zero border
    has_text_redacts = False
    for tb in text_blocks:
        if not (tb.get("_done") or tb.get("_removed")) and (tb.get("modified") or tb.get("deleted") or tb.get("coverOriginal")) and tb.get("origRect"):
            r = tb["origRect"]
            rect = pymupdf.Rect(r["x"] - 1, r["y"] - 1, r["x"] + r["w"] + 1, r["y"] + r["h"] + 1)
            fill_rgb = _hex_to_rgb01(tb.get("bgColor"), (1.0, 1.0, 1.0), is_bg=True)
            annot = page.add_redact_annot(rect, fill=fill_rgb)
            try:
                annot.set_border(width=0)
            except Exception:
                pass
            has_text_redacts = True

    if has_text_redacts:
        img_none = getattr(pymupdf, "PDF_REDACT_IMAGE_NONE", 0)
        gfx_none = getattr(pymupdf, "PDF_REDACT_LINE_ART_NONE", 0)
        txt_rm = getattr(pymupdf, "PDF_REDACT_TEXT_REMOVE", 0)
        page.apply_redactions(images=img_none, graphics=gfx_none, text=txt_rm)

    # Step B: Cover/delete modified or deleted embedded PDF images
    for pi in pdf_images:
        if (pi.get("deleted") or pi.get("modified")) and pi.get("origRect"):
            r = pi["origRect"]
            rect = pymupdf.Rect(r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"])
            bg_rgb = _hex_to_rgb01(pi.get("bgColor"), (1.0, 1.0, 1.0), is_bg=True)
            xref = pi.get("xref")
            if xref is not None and hasattr(page, "delete_image"):
                try:
                    page.delete_image(int(xref))
                except Exception:
                    pass
            shape = page.new_shape()
            shape.draw_rect(rect)
            shape.finish(color=None, fill=bg_rgb, width=0)
            shape.commit(overlay=True)

    # Step C: Cover patches for Cut/Move lifted regions
    for obj in objects:
        if obj.get("type") == "region" and obj.get("origRect"):
            r = obj["origRect"]
            rect = pymupdf.Rect(r["x"] - 1, r["y"] - 1, r["x"] + r["w"] + 1, r["y"] + r["h"] + 1)
            bg_rgb = _hex_to_rgb01(obj.get("bgColor"), (1.0, 1.0, 1.0), is_bg=True)
            shape = page.new_shape()
            shape.draw_rect(rect)
            shape.finish(color=None, fill=bg_rgb, width=0)
            shape.commit(overlay=True)

    # Step D: Gather active items sorted by zIndex
    render_queue: List[Tuple[int, str, Dict[str, Any]]] = []
    for pi in pdf_images:
        if not pi.get("deleted") and pi.get("modified"):
            render_queue.append((int(pi.get("zIndex", 5)), "image", pi))
    for tb in text_blocks:
        if not tb.get("deleted") and not tb.get("_done") and (tb.get("modified") or tb.get("coverOriginal")):
            render_queue.append((int(tb.get("zIndex", 10)), "text", tb))
    for obj in objects:
        otype = obj.get("type", "rect")
        if otype == "text":
            kind = "text"
        elif otype in ("image", "region"):
            kind = "image"
        else:
            kind = "shape"
        render_queue.append((int(obj.get("zIndex", 50)), kind, obj))

    render_queue.sort(key=lambda item: item[0])
    registered_fonts = set()

    for _, kind, it in render_queue:
        x = float(it.get("x", 0))
        y = float(it.get("y", 0))
        w = max(4.0, float(it.get("w", 20)))
        h = max(4.0, float(it.get("h", 20)))
        opacity = float(it.get("opacity", 1.0))
        rot_deg = float(it.get("rotation", 0.0) or 0.0) % 360.0
        rect = pymupdf.Rect(x, y, x + w, y + h)
        center_pt = pymupdf.Point(x + w / 2.0, y + h / 2.0)
        morph = (center_pt, pymupdf.Matrix(rot_deg)) if abs(rot_deg) > 0.25 else None

        if kind == "text":
            fill_col = it.get("fillColor")
            if fill_col and str(fill_col).lower() != "transparent":
                sh = page.new_shape()
                sh.draw_rect(rect)
                sh.finish(color=None, fill=_hex_to_rgb01(fill_col, is_bg=True), width=0, fill_opacity=opacity, morph=morph)
                sh.commit(overlay=True)

            text_val = it.get("text", "")
            if not text_val:
                continue

            fam_name = str(it.get("fontFamily", "Arial"))
            font_name = None
            font_file = None
            used_buf = False

            # 1) User-uploaded custom TTF/OTF font buffer (highest priority when selected!)
            if fam_name in custom_font_buffers:
                cust_buf = custom_font_buffers[fam_name]
                cust_key = "sq_cust_" + re.sub(r"[^a-zA-Z0-9]+", "_", fam_name).strip("_")
                if cust_key not in registered_fonts:
                    try:
                        page.insert_font(fontname=cust_key, fontbuffer=cust_buf)
                        registered_fonts.add(cust_key)
                        font_name = cust_key
                        used_buf = True
                    except Exception:
                        pass
                else:
                    font_name = cust_key
                    used_buf = True

            # 2) Exact original embedded PDF font buffer if style/weight unchanged and glyphs exist
            if not used_buf:
                orig_xref = it.get("origFontXref") or it.get("fontXref")
                same_style = (
                    fam_name == it.get("origFontFamily", fam_name)
                    and bool(it.get("bold", False)) == bool(it.get("origBold", it.get("bold", False)))
                    and bool(it.get("italic", False)) == bool(it.get("origItalic", it.get("italic", False)))
                    and int(it.get("fontWeight", 400) or 400) == int(it.get("origFontWeight", it.get("fontWeight", 400)) or 400)
                )
                if same_style and orig_xref is not None:
                    try:
                        ox = int(orig_xref)
                    except Exception:
                        ox = -1
                    if ox in src_font_buffers:
                        _, raw_buf = src_font_buffers[ox]
                        if _font_buffer_supports_text(raw_buf, text_val):
                            emb_name = f"sq_emb_{ox}"
                            if emb_name not in registered_fonts:
                                try:
                                    page.insert_font(fontname=emb_name, fontbuffer=raw_buf)
                                    registered_fonts.add(emb_name)
                                    font_name = emb_name
                                    used_buf = True
                                except Exception:
                                    pass
                            else:
                                font_name = emb_name
                                used_buf = True

            # 3) Otherwise resolve closest system / local ./fonts/ TTF/OTF with weight matching
            if not used_buf:
                font_name, font_file = _resolve_font_params(
                    fam_name,
                    bool(it.get("bold", False)),
                    bool(it.get("italic", False)),
                    str(it.get("fontCategory", "sans")),
                    int(it.get("fontWeight", 400) or 400),
                )
                if font_file and font_name not in registered_fonts:
                    try:
                        page.insert_font(fontname=font_name, fontfile=font_file)
                        registered_fonts.add(font_name)
                    except Exception:
                        font_name = "helv"
                        font_file = None

            align_map = {"left": 0, "center": 1, "right": 2}
            align_code = align_map.get(it.get("align", "left"), 0)
            fsize = max(5.0, float(it.get("fontSize", 12.0)))
            color_rgb = _hex_to_rgb01(it.get("color"), (0.0, 0.0, 0.0), is_bg=False)
            is_single_line = "\n" not in text_val
            line_h = max(0.85, float(it.get("lineHeight", 1.0 if is_single_line else 1.2)))
            ascent = max(0.65, min(1.05, float(it.get("ascent", 0.84) or 0.84)))

            # Expand slightly so descenders / width rounding never silently clip
            pad_w = max(fsize * 1.1, 14.0) if is_single_line else 8.0
            safe_rect = pymupdf.Rect(x, y, x + w + pad_w, y + h + max(fsize * 0.9, 12.0))

            # Explicit render_mode=0 & border_width=0 -> crisp pure glyph fills, ZERO outline thickening!
            rc = -1 if "_baseline" in it else page.insert_textbox(
                safe_rect,
                text_val,
                fontsize=fsize,
                fontname=font_name,
                fontfile=None if font_name in registered_fonts else font_file,
                color=color_rgb,
                render_mode=0,
                border_width=0,
                align=align_code,
                lineheight=line_h,
                fill_opacity=opacity,
                morph=morph,
                overlay=True,
            )
            if rc < 0:
                cy = y + it.get("_baseline", fsize * ascent)
                for ln in text_val.split("\n"):
                    page.insert_text(
                        pymupdf.Point(x, cy),
                        ln,
                        fontsize=fsize,
                        fontname=font_name,
                        color=color_rgb,
                        render_mode=0,
                        border_width=0,
                        fill_opacity=opacity,
                        morph=morph,
                        overlay=True,
                    )
                    cy += fsize * max(1.0, line_h)

        elif kind == "image":
            data_url = it.get("dataUrl")
            if not data_url:
                continue
            try:
                img_bytes = _decode_data_url(data_url)
                if abs(rot_deg) > 0.25 and Image is not None:
                    # Rotate raster image cleanly on transparent canvas before placement
                    im = Image.open(io.BytesIO(img_bytes)).convert("RGBA")
                    rotated = im.rotate(-rot_deg, resample=Image.BICUBIC, expand=True)
                    buf = io.BytesIO()
                    rotated.save(buf, format="PNG")
                    rw, rh = rotated.size
                    scale_x = w / max(1, im.width)
                    scale_y = h / max(1, im.height)
                    new_w = rw * scale_x
                    new_h = rh * scale_y
                    cx, cy = x + w / 2.0, y + h / 2.0
                    rot_rect = pymupdf.Rect(cx - new_w / 2.0, cy - new_h / 2.0, cx + new_w / 2.0, cy + new_h / 2.0)
                    page.insert_image(rot_rect, stream=buf.getvalue(), keep_proportion=False, overlay=True)
                else:
                    page.insert_image(rect, stream=img_bytes, keep_proportion=False, overlay=True)
            except Exception:
                continue

        elif kind == "shape":
            otype = it.get("type", "rect")
            fill_str = it.get("fillColor")
            stroke_str = it.get("strokeColor")
            sw = max(0.0, float(it.get("strokeWidth", 2.0)))
            has_fill = bool(fill_str and str(fill_str).lower() != "transparent")
            has_stroke = bool(sw > 0 and stroke_str and str(stroke_str).lower() != "transparent")
            fill_rgb = _hex_to_rgb01(fill_str, is_bg=True) if has_fill else None
            stroke_rgb = _hex_to_rgb01(stroke_str, is_bg=False) if has_stroke else None

            sh = page.new_shape()
            if otype == "rect":
                sh.draw_rect(rect)
                sh.finish(
                    color=stroke_rgb,
                    fill=fill_rgb,
                    width=sw if has_stroke else 0,
                    fill_opacity=opacity,
                    stroke_opacity=opacity,
                    morph=morph,
                )
            elif otype == "ellipse":
                sh.draw_oval(rect)
                sh.finish(
                    color=stroke_rgb,
                    fill=fill_rgb,
                    width=sw if has_stroke else 0,
                    fill_opacity=opacity,
                    stroke_opacity=opacity,
                    morph=morph,
                )
            elif otype == "arrow":
                dx = float(it.get("dirX", 1))
                dy = float(it.get("dirY", 1))
                p1 = pymupdf.Point(x + w if dx < 0 else x, y + h if dy < 0 else y)
                p2 = pymupdf.Point(x if dx < 0 else x + w, y if dy < 0 else y + h)
                col = stroke_rgb or (0.94, 0.27, 0.27)
                sh.draw_line(p1, p2)
                sh.finish(color=col, width=max(1.0, sw), lineCap=1, stroke_opacity=opacity, morph=morph)

                ang = math.atan2(p2.y - p1.y, p2.x - p1.x)
                hl = max(10.0, sw * 4.2)
                tp1 = pymupdf.Point(p2.x - hl * math.cos(ang - math.pi / 6), p2.y - hl * math.sin(ang - math.pi / 6))
                tp2 = pymupdf.Point(p2.x - hl * math.cos(ang + math.pi / 6), p2.y - hl * math.sin(ang + math.pi / 6))
                sh.draw_polyline([p2, tp1, tp2, p2])
                sh.finish(color=col, fill=col, fill_opacity=opacity, stroke_opacity=opacity, morph=morph)
            elif otype == "path":
                pts = it.get("points") or []
                if len(pts) >= 2:
                    py_pts = [pymupdf.Point(x + float(p["nx"]) * w, y + float(p["ny"]) * h) for p in pts]
                    sh.draw_polyline(py_pts)
                    sh.finish(
                        color=stroke_rgb or (0.15, 0.39, 0.92),
                        width=max(1.0, sw),
                        lineCap=1,
                        lineJoin=1,
                        stroke_opacity=opacity,
                        morph=morph,
                    )
            sh.commit(overlay=True)


def build_edited_pdf(payload: Dict[str, Any]) -> bytes:
    sources_raw = payload.get("sources") or {}
    pages_spec = payload.get("pages") or []
    custom_fonts_raw = payload.get("customFonts") or {}

    custom_font_buffers: Dict[str, bytes] = {}
    for fname, fmeta in custom_fonts_raw.items():
        if not isinstance(fmeta, dict):
            continue
        b64 = fmeta.get("base64")
        if b64:
            try:
                custom_font_buffers[str(fname)] = base64.b64decode(b64)
            except Exception:
                continue

    warnings: set = payload.setdefault("_warnings", set())
    pdf_cache: Dict[str, Any] = {}
    img_cache: Dict[str, bytes] = {}
    out_doc = pymupdf.open()

    try:
        for sid, sdata in sources_raw.items():
            raw = base64.b64decode(sdata.get("base64", ""))
            if sdata.get("type") == "pdf":
                pdf_cache[sid] = pymupdf.open(stream=raw, filetype="pdf")
            else:
                img_cache[sid] = raw

        for item in pages_spec:
            sid = item.get("sourceId")
            extra_rot = int(item.get("rotation", 0)) % 360
            edits = item.get("edits")
            src_info = sources_raw.get(sid) or {}

            if src_info.get("type") == "pdf" and sid in pdf_cache:
                src_doc = pdf_cache[sid]
                pidx = int(item.get("pageIndex", 0))
                if not edits:
                    out_doc.insert_pdf(src_doc, from_page=pidx, to_page=pidx)
                    if extra_rot:
                        pg = out_doc[-1]
                        pg.set_rotation((pg.rotation + extra_rot) % 360)
                else:
                    # full copy, so glyphs can be borrowed from the same font on other pages
                    work = pymupdf.open(stream=base64.b64decode(sources_raw[sid]["base64"]), filetype="pdf")
                    wp = work[pidx]
                    _safe_remove_rotation(wp)
                    _, _, src_font_buffers = _extract_page_fonts(work, wp, include_base64=False)
                    _apply_page_edits(wp, edits, src_font_buffers, custom_font_buffers, warnings)
                    if extra_rot:
                        wp.set_rotation((wp.rotation + extra_rot) % 360)
                    out_doc.insert_pdf(work, from_page=pidx, to_page=pidx)
                    work.close()
            elif sid in img_cache:
                w = float(item.get("natW", 595.28))
                h = float(item.get("natH", 841.89))
                pg = out_doc.new_page(width=w, height=h)
                pg.insert_image(pg.rect, stream=img_cache[sid], keep_proportion=False)
                if edits:
                    _apply_page_edits(pg, edits, None, custom_font_buffers)
                if extra_rot:
                    pg.set_rotation(extra_rot % 360)

        out_doc.set_metadata({**out_doc.metadata, "producer": "Squirrel.pdf engine 3"})
        return out_doc.tobytes(garbage=3, deflate=True)
    finally:
        out_doc.close()
        for doc in pdf_cache.values():
            try:
                doc.close()
            except Exception:
                pass
