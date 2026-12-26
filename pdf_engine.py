"""
Squirrel.pdf — Python PyMuPDF Backend Engine (pdf_engine.py)
Provides true native PDF text/image inspection, permanent PDF stream redaction,
and selectable Unicode/Cyrillic vector text replacement.
Linked by server.py -> consumed by pdf-engine.js & index.html.
"""

from __future__ import annotations

import base64
import io
import math
import os
import platform
from typing import Any, Dict, List, Optional, Tuple

try:
    import pymupdf
except ImportError:
    import fitz as pymupdf  # Fallback for older PyMuPDF installs

try:
    from PIL import Image
except ImportError:
    Image = None


# ---------------------------------------------------------------------------
# Cross-platform Unicode / Cyrillic TTF font discovery
# ---------------------------------------------------------------------------
_FONT_CANDIDATES: Dict[str, List[str]] = {
    "sans": [
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\calibri.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSans.ttf",
    ],
    "sans_bold": [
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\calibrib.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/Library/Fonts/Arial Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    ],
    "sans_italic": [
        r"C:\Windows\Fonts\ariali.ttf",
        r"C:\Windows\Fonts\segoeuii.ttf",
        "/System/Library/Fonts/Supplemental/Arial Italic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansOblique.ttf",
    ],
    "sans_bold_italic": [
        r"C:\Windows\Fonts\arialbi.ttf",
        r"C:\Windows\Fonts\segoeuiz.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf",
    ],
    "serif": [
        r"C:\Windows\Fonts\times.ttf",
        r"C:\Windows\Fonts\georgia.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman.ttf",
        "/System/Library/Fonts/Supplemental/Georgia.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
    ],
    "serif_bold": [
        r"C:\Windows\Fonts\timesbd.ttf",
        r"C:\Windows\Fonts\georgiab.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
    ],
    "serif_italic": [
        r"C:\Windows\Fonts\timesi.ttf",
        r"C:\Windows\Fonts\georgiai.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman Italic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
    ],
    "mono": [
        r"C:\Windows\Fonts\cour.ttf",
        r"C:\Windows\Fonts\consola.ttf",
        "/System/Library/Fonts/Supplemental/Courier New.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
    ],
    "mono_bold": [
        r"C:\Windows\Fonts\courbd.ttf",
        r"C:\Windows\Fonts\consolab.ttf",
        "/System/Library/Fonts/Supplemental/Courier New Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
    ],
}


def find_font_file(style_key: str) -> Optional[str]:
    for path in _FONT_CANDIDATES.get(style_key, []):
        if os.path.isfile(path):
            return path
    # Fallback to base sans
    for path in _FONT_CANDIDATES.get("sans", []):
        if os.path.isfile(path):
            return path
    return None


def get_primary_cyrillic_font_name() -> str:
    p = find_font_file("sans")
    return os.path.basename(p) if p else "built-in Base14"


def get_engine_version() -> str:
    return getattr(pymupdf, "VersionBind", getattr(pymupdf, "__version__", "unknown"))


def _resolve_font_params(family: str, bold: bool, italic: bool) -> Tuple[str, Optional[str]]:
    fam_l = (family or "").lower()
    if "courier" in fam_l or "mono" in fam_l:
        key = "mono_bold" if bold else "mono"
        base = "cour"
    elif "times" in fam_l or "georgia" in fam_l or "serif" in fam_l:
        if bold:
            key = "serif_bold"
        elif italic:
            key = "serif_italic"
        else:
            key = "serif"
        base = "tiro"
    else:
        if bold and italic:
            key = "sans_bold_italic"
        elif bold:
            key = "sans_bold"
        elif italic:
            key = "sans_italic"
        else:
            key = "sans"
        base = "helv"

    font_path = find_font_file(key)
    if font_path:
        return f"sq_{key}", font_path
    return base, None


# ---------------------------------------------------------------------------
# Color & Data URI helpers
# ---------------------------------------------------------------------------
def _int_color_to_hex(color_int: int) -> str:
    r = (color_int >> 16) & 255
    g = (color_int >> 8) & 255
    b = color_int & 255
    return f"#{r:02x}{g:02x}{b:02x}"


def _hex_to_rgb01(hex_str: Optional[str], default: Tuple[float, float, float] = (0.0, 0.0, 0.0)) -> Tuple[float, float, float]:
    if not hex_str or not isinstance(hex_str, str):
        return default
    clean = hex_str.strip().lstrip("#")
    if clean.lower() == "transparent" or len(clean) < 3:
        return default
    if len(clean) == 3:
        clean = "".join(ch * 2 for ch in clean)
    try:
        r = int(clean[0:2], 16) / 255.0
        g = int(clean[2:4], 16) / 255.0
        b = int(clean[4:6], 16) / 255.0
        return (r, g, b)
    except ValueError:
        return default


def _decode_data_url(data_url: str) -> bytes:
    if "," in data_url:
        _, b64 = data_url.split(",", 1)
    else:
        b64 = data_url
    return base64.b64decode(b64)


def _classify_font(raw_name: str, flags: int) -> Tuple[str, bool, bool]:
    low = (raw_name or "").lower()
    if any(k in low for k in ("courier", "mono", "consolas", "menlo")):
        family = "Courier New"
    elif any(k in low for k in ("times", "serif", "georgia", "garamond", "palatino")):
        family = "Times New Roman"
    else:
        family = "Inter"
    bold = bool(flags & 16) or any(k in low for k in ("bold", "black", "heavy", "semibold", "demi"))
    italic = bool(flags & 2) or any(k in low for k in ("italic", "oblique"))
    return family, bold, italic


def _safe_remove_rotation(page: Any) -> None:
    if getattr(page, "rotation", 0) % 360 != 0:
        if hasattr(page, "remove_rotation"):
            try:
                page.remove_rotation()
            except Exception:
                pass


# ---------------------------------------------------------------------------
# 1. Inspect PDF Page (Text Blocks + Embedded Raster Images)
# ---------------------------------------------------------------------------
def inspect_pdf_page(pdf_bytes: bytes, page_index: int, mode: str = "lines") -> Dict[str, Any]:
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        if page_index < 0 or page_index >= len(doc):
            raise ValueError(f"Invalid page_index: {page_index}")

        # Isolate single page and normalize rotation to 0
        work = pymupdf.open()
        work.insert_pdf(doc, from_page=page_index, to_page=page_index)
        page = work[0]
        _safe_remove_rotation(page)
        rect = page.rect

        text_blocks: List[Dict[str, Any]] = []
        raw_dict = page.get_text("dict")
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
                fam, bold, italic = _classify_font(first_span.get("font", ""), int(first_span.get("flags", 0)))
                joined_lines = []
                for ln in lines:
                    lt = "".join(sp.get("text", "") for sp in ln.get("spans", []))
                    if lt.strip():
                        joined_lines.append(lt)
                text_str = "\n".join(joined_lines)
                if not text_str.strip():
                    continue
                text_blocks.append({
                    "id": f"tb-py-{page_index}-{seq}",
                    "text": text_str,
                    "x": round(max(0.0, b_rect.x0), 2),
                    "y": round(max(0.0, b_rect.y0), 2),
                    "w": round(max(8.0, b_rect.width + 2), 2),
                    "h": round(max(8.0, b_rect.height), 2),
                    "fontSize": round(float(first_span.get("size", 12.0)), 1),
                    "fontFamily": fam,
                    "bold": bold,
                    "italic": italic,
                    "color": _int_color_to_hex(int(first_span.get("color", 0))),
                    "rotation": 0,
                })
                seq += 1
            elif mode == "words":
                for ln in lines:
                    for sp in ln.get("spans", []):
                        txt = sp.get("text", "")
                        if not txt.strip():
                            continue
                        sr = pymupdf.Rect(sp["bbox"])
                        fam, bold, italic = _classify_font(sp.get("font", ""), int(sp.get("flags", 0)))
                        text_blocks.append({
                            "id": f"tb-py-{page_index}-{seq}",
                            "text": txt,
                            "x": round(max(0.0, sr.x0), 2),
                            "y": round(max(0.0, sr.y0), 2),
                            "w": round(max(8.0, sr.width + 2), 2),
                            "h": round(max(8.0, sr.height), 2),
                            "fontSize": round(float(sp.get("size", 12.0)), 1),
                            "fontFamily": fam,
                            "bold": bold,
                            "italic": italic,
                            "color": _int_color_to_hex(int(sp.get("color", 0))),
                            "rotation": 0,
                        })
                        seq += 1
            else:
                # Default: "lines"
                for ln in lines:
                    spans = [sp for sp in ln.get("spans", []) if sp.get("text", "")]
                    txt = "".join(sp.get("text", "") for sp in spans)
                    if not txt.strip():
                        continue
                    lr = pymupdf.Rect(ln["bbox"])
                    first_span = next((s for s in spans if s.get("text", "").strip()), spans[0])
                    fam, bold, italic = _classify_font(first_span.get("font", ""), int(first_span.get("flags", 0)))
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
                        "fontFamily": fam,
                        "bold": bold,
                        "italic": italic,
                        "color": _int_color_to_hex(int(first_span.get("color", 0))),
                        "rotation": ang,
                    })
                    seq += 1

        # Extract embedded raster images as draggable objects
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

            # Decode image once to PNG data URL
            data_url = None
            try:
                pix = pymupdf.Pixmap(work, xref)
                if pix.n - pix.alpha > 3:  # CMYK or other colorspace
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
                # Skip invisible or tiny 1x1 tracking pixels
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
            "textBlocks": text_blocks,
            "pdfImages": pdf_images,
        }
    finally:
        doc.close()


# ---------------------------------------------------------------------------
# 2. Apply Edits & Export True Vector PDF (Redactions + Unicode Text + Objects)
# ---------------------------------------------------------------------------
def _apply_page_edits(page: Any, edits: Dict[str, Any]) -> None:
    text_blocks = edits.get("textBlocks") or []
    pdf_images = edits.get("pdfImages") or []
    objects = edits.get("objects") or []

    # Step A: True PDF stream redaction for modified / moved / deleted text blocks
    has_text_redacts = False
    for tb in text_blocks:
        if (tb.get("modified") or tb.get("deleted") or tb.get("coverOriginal")) and tb.get("origRect"):
            r = tb["origRect"]
            rect = pymupdf.Rect(r["x"] - 1, r["y"] - 1, r["x"] + r["w"] + 1, r["y"] + r["h"] + 1)
            fill_rgb = _hex_to_rgb01(tb.get("bgColor"), (1.0, 1.0, 1.0))
            page.add_redact_annot(rect, fill=fill_rgb)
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
            bg_rgb = _hex_to_rgb01(pi.get("bgColor"), (1.0, 1.0, 1.0))
            xref = pi.get("xref")
            if xref is not None and hasattr(page, "delete_image"):
                try:
                    page.delete_image(int(xref))
                except Exception:
                    pass
            shape = page.new_shape()
            shape.draw_rect(rect)
            shape.finish(color=None, fill=bg_rgb)
            shape.commit(overlay=True)

    # Step C: Cover patches for Cut/Move lifted regions
    for obj in objects:
        if obj.get("type") == "region" and obj.get("origRect"):
            r = obj["origRect"]
            rect = pymupdf.Rect(r["x"] - 1, r["y"] - 1, r["x"] + r["w"] + 1, r["y"] + r["h"] + 1)
            bg_rgb = _hex_to_rgb01(obj.get("bgColor"), (1.0, 1.0, 1.0))
            shape = page.new_shape()
            shape.draw_rect(rect)
            shape.finish(color=None, fill=bg_rgb)
            shape.commit(overlay=True)

    # Step D: Gather all active items sorted by zIndex
    render_queue: List[Tuple[int, str, Dict[str, Any]]] = []
    for pi in pdf_images:
        if not pi.get("deleted") and pi.get("modified"):
            render_queue.append((int(pi.get("zIndex", 5)), "image", pi))
    for tb in text_blocks:
        if not tb.get("deleted") and (tb.get("modified") or tb.get("coverOriginal")):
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
        rotation = float(it.get("rotation", 0.0)) % 360.0
        rect = pymupdf.Rect(x, y, x + w, y + h)

        if kind == "text":
            fill_col = it.get("fillColor")
            if fill_col and str(fill_col).lower() != "transparent":
                sh = page.new_shape()
                sh.draw_rect(rect)
                sh.finish(color=None, fill=_hex_to_rgb01(fill_col), fill_opacity=opacity)
                sh.commit(overlay=True)

            text_val = it.get("text", "")
            if not text_val:
                continue

            font_name, font_file = _resolve_font_params(
                it.get("fontFamily", "Inter"),
                bool(it.get("bold", False)),
                bool(it.get("italic", False)),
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
            color_rgb = _hex_to_rgb01(it.get("color"), (0.0, 0.0, 0.0))
            line_h = max(0.8, float(it.get("lineHeight", 1.2)))

            # Slightly expand box bottom so descenders/wrapped lines never silently vanish
            safe_rect = pymupdf.Rect(x, y, x + w + 4, y + h + max(fsize * 0.9, 12))
            rc = page.insert_textbox(
                safe_rect,
                text_val,
                fontsize=fsize,
                fontname=font_name,
                fontfile=font_file if font_name not in registered_fonts else None,
                color=color_rgb,
                align=align_code,
                lineheight=line_h,
                fill_opacity=opacity,
                stroke_opacity=opacity,
            )
            if rc < 0:
                # Fallback: draw line-by-line at exact baseline so nothing ever clips!
                cy = y + fsize * 0.9
                for ln in text_val.split("\n"):
                    page.insert_text(
                        pymupdf.Point(x, cy),
                        ln,
                        fontsize=fsize,
                        fontname=font_name,
                        color=color_rgb,
                        fill_opacity=opacity,
                    )
                    cy += fsize * line_h

        elif kind == "image":
            data_url = it.get("dataUrl")
            if not data_url:
                continue
            try:
                img_bytes = _decode_data_url(data_url)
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
            fill_rgb = _hex_to_rgb01(fill_str) if has_fill else None
            stroke_rgb = _hex_to_rgb01(stroke_str) if has_stroke else None

            sh = page.new_shape()
            if otype == "rect":
                sh.draw_rect(rect)
                sh.finish(
                    color=stroke_rgb,
                    fill=fill_rgb,
                    width=sw if has_stroke else 0,
                    fill_opacity=opacity,
                    stroke_opacity=opacity,
                )
            elif otype == "ellipse":
                sh.draw_oval(rect)
                sh.finish(
                    color=stroke_rgb,
                    fill=fill_rgb,
                    width=sw if has_stroke else 0,
                    fill_opacity=opacity,
                    stroke_opacity=opacity,
                )
            elif otype == "arrow":
                dx = float(it.get("dirX", 1))
                dy = float(it.get("dirY", 1))
                p1 = pymupdf.Point(x + w if dx < 0 else x, y + h if dy < 0 else y)
                p2 = pymupdf.Point(x if dx < 0 else x + w, y if dy < 0 else y + h)
                col = stroke_rgb or (0.94, 0.27, 0.27)
                sh.draw_line(p1, p2)
                sh.finish(color=col, width=max(1.0, sw), lineCap=1, stroke_opacity=opacity)

                ang = math.atan2(p2.y - p1.y, p2.x - p1.x)
                hl = max(10.0, sw * 4.2)
                tp1 = pymupdf.Point(p2.x - hl * math.cos(ang - math.pi / 6), p2.y - hl * math.sin(ang - math.pi / 6))
                tp2 = pymupdf.Point(p2.x - hl * math.cos(ang + math.pi / 6), p2.y - hl * math.sin(ang + math.pi / 6))
                sh.draw_polyline([p2, tp1, tp2, p2])
                sh.finish(color=col, fill=col, fill_opacity=opacity, stroke_opacity=opacity)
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
                    )
            sh.commit(overlay=True)


def build_edited_pdf(payload: Dict[str, Any]) -> bytes:
    sources_raw = payload.get("sources") or {}
    pages_spec = payload.get("pages") or []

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
                    work = pymupdf.open()
                    work.insert_pdf(src_doc, from_page=pidx, to_page=pidx)
                    wp = work[0]
                    _safe_remove_rotation(wp)
                    _apply_page_edits(wp, edits)
                    if extra_rot:
                        wp.set_rotation((wp.rotation + extra_rot) % 360)
                    out_doc.insert_pdf(work)
                    work.close()
            elif sid in img_cache:
                w = float(item.get("natW", 595.28))
                h = float(item.get("natH", 841.89))
                pg = out_doc.new_page(width=w, height=h)
                pg.insert_image(pg.rect, stream=img_cache[sid], keep_proportion=False)
                if edits:
                    _apply_page_edits(pg, edits)
                if extra_rot:
                    pg.set_rotation(extra_rot % 360)

        return out_doc.tobytes(garbage=3, deflate=True)
    finally:
        out_doc.close()
        for doc in pdf_cache.values():
            try:
                doc.close()
            except Exception:
                pass
