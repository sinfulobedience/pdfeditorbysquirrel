"""Seamless text editing: rewrite edited lines with the PDF's OWN font objects.

Unchanged glyphs keep their exact original positions; the background is never painted over.
"""
from __future__ import annotations

import difflib
import math
import re
from statistics import median

import pymupdf

pymupdf.TOOLS.set_subset_fontnames(True)  # "ABCDEF+Name": tells subsets apart

_ALIASES = {"helvetica": ["arial", "liberationsans", "nimbussans"], "arial": ["liberationsans"],
            "timesroman": ["timesnewroman", "liberationserif"], "timesnewroman": ["liberationserif"],
            "courier": ["couriernew", "liberationmono"], "georgia": ["gelasio"], "calibri": ["carlito"], "cambria": ["caladea"]}
_NAMES = None


def _norm(name):
    n = re.sub(r"[^a-z0-9]", "", re.sub(r"^[A-Z]{6}\+", "", name or "").lower())
    n = re.sub(r"(psmt|mt)$", "", n)
    n = re.sub(r"ps(?=bold|italic)", "", n)
    return n.replace("regular", "").replace("book", "") or n


def real_name(doc, name):
    """Type3 fonts (Chrome/Skia PDFs) are only "Type3 (12 0 R)": read the true name from the descriptor."""
    m = re.match(r"Type3 \((\d+) 0 R\)", name or "")
    if not m:
        return name
    t, v = doc.xref_get_key(int(m.group(1)), "FontDescriptor")
    if t != "xref":
        return name
    fd = int(v.split()[0])
    real = re.sub(r"^[A-Z]{6}\+", "", doc.xref_get_key(fd, "FontName")[1].lstrip("/"))
    weight, angle = doc.xref_get_key(fd, "FontWeight")[1], doc.xref_get_key(fd, "ItalicAngle")[1]
    if weight != "null" and float(weight) >= 600 and "Bold" not in real:
        real += "-Bold"
    if angle not in ("null", "0") and "Italic" not in real:
        real += "-Italic"
    return real


def find_full_font(basefont, exact_only=False):
    """Path of an installed full font with the same name (or a metric-compatible one)."""
    global _NAMES
    if _NAMES is None:
        from pdf_engine import _get_system_font_index
        _NAMES = {}
        for e in _get_system_font_index():
            try:
                _NAMES.setdefault(_norm(pymupdf.Font(fontfile=e["path"]).name), e["path"])
            except Exception:
                pass
    key = _norm(basefont)
    if key in _NAMES or exact_only:
        return _NAMES.get(key)
    m = re.match(r"(.*?)((?:bold)?(?:italic|oblique)?)$", key)
    fam, style = m.group(1), m.group(2).replace("oblique", "italic")
    return next((_NAMES[a + style] for a in _ALIASES.get(fam, []) if a + style in _NAMES), None)


class _Font:
    def __init__(self, doc, info):
        self.doc, self.xref, kind, self.base = doc, info[0], info[2], info[3]
        self.two = kind == "Type0"
        self.type3 = kind == "Type3"
        self.key = self.base or f"Type3 ({self.xref} 0 R)"  # the name MuPDF reports for spans
        self.base = real_name(doc, self.key)
        self.chars = {}  # text -> character code
        t, v = doc.xref_get_key(self.xref, "ToUnicode")
        if t == "xref":
            self._tounicode(doc.xref_stream(int(v.split()[0])).decode("latin1"))
        if self.two:
            if "Identity" not in str(info[5]):
                self.chars = {}
        elif not self.chars:
            enc = self._get(self.xref, "Encoding")
            codec = "mac_roman" if "MacRoman" in enc else "cp1252"
            for code in range(32, 256):
                ch = bytes([code]).decode(codec, "ignore")
                if ch:
                    self.chars.setdefault(ch, code)
        self.widths, self.default = {}, None
        self._load_widths(kind)

    def _get(self, xref, key):
        t, v = self.doc.xref_get_key(xref, key)
        if t == "xref":
            v = self.doc.xref_object(int(v.split()[0]), compressed=True)
        return "" if t == "null" else v

    def _tounicode(self, cmap):
        def uni(h):
            return bytes.fromhex(h.zfill((len(h) + 3) // 4 * 4)).decode("utf-16-be", "ignore")
        for block in re.findall(r"beginbfchar(.*?)endbfchar", cmap, re.S):
            for a, b in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
                self.chars.setdefault(uni(b), int(a, 16))
        for block in re.findall(r"beginbfrange(.*?)endbfrange", cmap, re.S):
            for lo, hi, dst in re.findall(r"<(\w+)>\s*<(\w+)>\s*(<\w+>|\[[^\]]*\])", block):
                lo, hi = int(lo, 16), int(hi, 16)
                if dst.startswith("["):
                    for i, h in enumerate(re.findall(r"<(\w+)>", dst)):
                        self.chars.setdefault(uni(h), lo + i)
                else:
                    s = uni(dst[1:-1])
                    for i in range(hi - lo + 1):
                        if s:
                            self.chars.setdefault(s[:-1] + chr(ord(s[-1]) + i), lo + i)

    def _load_widths(self, kind):
        if self.two:
            m = re.search(r"(\d+) 0 R", self._get(self.xref, "DescendantFonts"))
            if not m:
                return
            d = int(m.group(1))
            self.default = float(self._get(d, "DW") or 1000)
            tok = re.findall(r"\[|\]|-?[\d.]+", self._get(d, "W")[1:-1])
            i = 0
            while i + 1 < len(tok):
                first = int(float(tok[i]))
                if tok[i + 1] == "[":
                    end = tok.index("]", i + 2)
                    for k, w in enumerate(tok[i + 2:end]):
                        self.widths[first + k] = float(w)
                    i = end + 1
                else:
                    for c in range(first, int(float(tok[i + 1])) + 1):
                        self.widths[c] = float(tok[i + 2])
                    i += 3
            return
        arr = re.findall(r"-?[\d.]+", self._get(self.xref, "Widths"))
        first = int(self._get(self.xref, "FirstChar") or 0)
        k = 1.0
        if kind == "Type3":
            k = float(re.findall(r"-?[\d.]+", self._get(self.xref, "FontMatrix"))[0]) * 1000
        self.widths = {first + i: float(w) * k for i, w in enumerate(arr)}

    def width(self, ch):  # in em, None if unknown
        code = self.chars.get(ch)
        if code is None:
            return None
        if code in self.widths:
            return self.widths[code] / 1000
        if self.default is not None:
            return self.default / 1000
        name = pymupdf.Base14_fontdict.get(self.base.lower())
        return pymupdf.get_text_length(ch, fontname=name, fontsize=1) if name else None

    def hex(self, ch):
        return f"{self.chars[ch]:0{4 if self.two else 2}X}"


class _Extra:
    """Full installed font, used only for glyphs absent from the embedded subset."""
    def __init__(self, page, path):
        self.font = pymupdf.Font(fontfile=path)
        name = "SqX" + re.sub(r"\W", "", self.font.name)
        self.xref = page.insert_font(fontname=name, fontfile=path)

    def has(self, ch):
        return self.font.has_glyph(ord(ch)) > 0

    def width(self, ch):
        return self.font.glyph_advance(ord(ch))

    def hex(self, ch):
        return f"{self.font.has_glyph(ord(ch)):04X}"


class Rewriter:
    def __init__(self, doc, page, warnings):
        self.doc, self.page, self.warnings = doc, page, warnings
        self.fonts, self.seen, self.extra, self.glyphs, self.scanned = {}, {}, {}, {}, set()
        self._scan(page.number)
        flags = pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES
        self.lines = [
            ([dict(c, font=s["font"], size=s["size"], color=s["color"]) for s in ln["spans"] for c in s["chars"]], ln["dir"])
            for b in page.get_text("rawdict", flags=flags)["blocks"] for ln in b.get("lines", [])
        ]
        self.trace = {}
        for s in page.get_texttrace():
            for c in s["chars"]:
                self.trace.setdefault((round(c[2][0], 1), round(c[2][1], 1)), []).append(s)

    def _scan(self, pno):
        if pno in self.scanned:
            return
        self.scanned.add(pno)
        page = self.doc[pno]
        for info in page.get_fonts(full=True):
            font = _Font(self.doc, info)
            self.fonts.setdefault(font.key, font)
        for s in page.get_texttrace():
            self.seen.setdefault(s["font"], set()).update(chr(c[0]) for c in s["chars"])

    def _font(self, name):
        if name in self.fonts:
            return self.fonts[name]
        return next((f for f in self.fonts.values() if _norm(f.base) == _norm(self._real(name))), None)

    def _real(self, name):
        return real_name(self.doc, name)

    def _usable(self, font, ch):
        if font is None or ch not in font.chars:
            return False
        subset = font.type3 or "+" in font.key
        return not subset or ch in self.seen.get(font.key, ())

    def _pick(self, name, ch):
        """Original font, then another subset of the same font anywhere in the file."""
        own = self._font(name)
        for pno in [None] + list(range(min(len(self.doc), 60))):
            if pno is not None:
                self._scan(pno)
            for f in [own] + list(self.fonts.values()):
                if f and _norm(f.base) == _norm(self._real(name)) and self._usable(f, ch):
                    return f
        return None

    def _extra(self, name, word):
        """A full font that has EVERY letter of `word`: same name first, then look-alikes."""
        from pdf_engine import find_font_file
        name = self._real(name)
        low = name.lower()
        cat = "mono" if re.search("mono|courier", low) else "serif" if re.search("times|(?<!sans)serif|georgia|cambria", low) else "sans"
        bold, italic = "bold" in low, bool(re.search("italic|oblique", low))
        style = ("bold" if bold else "") + ("italic" if italic else "")
        exact = find_full_font(name, exact_only=True)
        paths = [exact, find_full_font(name),
                 find_font_file(cat + ("_bold" if bold else "") + ("_italic" if italic else ""), cat),
                 find_full_font("LiberationSerif" + style if cat == "serif" else "LiberationSans" + style),
                 find_full_font("DejaVuSerif" + style if cat == "serif" else "DejaVuSans" + style)]
        for path in paths:
            if not path:
                continue
            if path not in self.glyphs:
                self.glyphs[path] = pymupdf.Font(fontfile=path)
            if not all(self.glyphs[path].has_glyph(ord(c)) for c in word if not c.isspace()):
                continue
            if path not in self.extra:
                self.extra[path] = _Extra(self.page, path)
            if path != exact:
                self.warnings.add(f"{name.split('+')[-1]}: в PDF нет некоторых букв из «{word}», слово набрано шрифтом "
                                  f"{self.extra[path].font.name}. Загрузите оригинальный .ttf кнопкой «Загрузить шрифт».")
            return self.extra[path]
        raise ValueError(f"Нет шрифта с буквами из «{word}». Загрузите оригинальный .ttf кнопкой «Загрузить шрифт».")

    def lines_in(self, r):
        out = []
        for chars, direction in self.lines:
            inside = [c for c in chars
                      if r["x"] - 1 <= (c["bbox"][0] + c["bbox"][2]) / 2 <= r["x"] + r["w"] + 1
                      and r["y"] - 1 <= (c["bbox"][1] + c["bbox"][3]) / 2 <= r["y"] + r["h"] + 1]
            if inside:
                out.append((inside, direction))
        return out

    def invisible(self, lines):  # OCR layer over a scan: cannot be rewritten natively
        return any(s["type"] == 3 or s["opacity"] == 0 for chars, _ in lines for c in chars
                   for s in self.trace.get((round(c["origin"][0], 1), round(c["origin"][1], 1)), []))

    def plan(self, tb, lines):
        """Glyph placements for the new text: (font, hex, point, direction, size, hscale, paint)."""
        r = tb["origRect"]
        scale = float(tb.get("fontSize") or 1) / float(tb.get("origFontSize") or tb.get("fontSize") or 1)
        shift_box = pymupdf.Point(float(tb.get("x", r["x"])) - r["x"], float(tb.get("y", r["y"])) - r["y"])
        new_color = tb.get("color") if tb.get("color") != tb.get("origColor") else None
        out = []
        base0 = pymupdf.Point(lines[0][0][0]["origin"])
        step = (pymupdf.Point(lines[1][0][0]["origin"]).y - base0.y) if len(lines) > 1 else lines[0][0][0]["size"] * 1.2
        for li, text in enumerate(str(tb.get("text", "")).split("\n")):
            chars, (dx, dy) = lines[min(li, len(lines) - 1)]
            extra_down = max(0, li - len(lines) + 1) * step
            start = pymupdf.Point(chars[0]["origin"])
            t = [(c["origin"][0] - start.x) * dx + (c["origin"][1] - start.y) * dy for c in chars]
            old = "".join(c["c"] for c in chars)

            # fit the original letter spacing (Tc) or horizontal scaling (Tz)
            pairs = []
            for i in range(len(chars) - 1):
                f = self._font(chars[i]["font"])
                w = f.width(old[i]) if f and old[i] != " " and old[i + 1] != " " else None
                if w:
                    pairs.append((t[i + 1] - t[i], w * chars[i]["size"]))
            tc, hs = 0.0, 1.0
            if pairs:
                add = median(a - n for a, n in pairs)
                mul = median(a / n for a, n in pairs)
                if median(abs(a - n * mul) for a, n in pairs) + 0.005 < median(abs(a - n - add) for a, n in pairs):
                    hs = mul if abs(mul - 1) > 0.005 else 1.0
                else:
                    tc = add if abs(add) > 0.03 else 0.0
            spaces = [t[i + 1] - t[i] for i in range(len(chars) - 1) if old[i] == " "]

            def nominal(ch, st, font):
                if ch == " ":
                    if spaces:
                        return median(spaces)
                    w = font.width(ch) if font else None
                    return (w or 0.25) * st["size"] * hs + tc
                return ((font.width(ch) if font else None) or 0.5) * st["size"] * hs + tc

            def orig_t(i):
                if i < len(chars):
                    return t[i]
                last = chars[-1]
                return t[-1] + nominal(old[-1], last, self._font(last["font"]))

            # no identical font for a missing letter: set the WHOLE word in the look-alike, never one letter
            whole, key = {}, list(text)
            matcher = difflib.SequenceMatcher(None, old, text, autojunk=False)
            for tag, i1, i2, j1, j2 in matcher.get_opcodes():
                for j in range(j1, j2):
                    st = chars[min(i1 + (j - j1), len(chars) - 1)]
                    if text[j].isspace() or j in whole or self._pick(st["font"], text[j]) or find_full_font(self._real(st["font"]), exact_only=True):
                        continue
                    for m in re.finditer(r"\S+", text):
                        if m.start() <= j < m.end():
                            other = self._extra(st["font"], m.group())
                            for n in range(m.start(), m.end()):
                                whole[n], key[n] = other, "\0"

            placed, shift = [], 0.0  # (char, style, font, offset)
            for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, old, "".join(key), autojunk=False).get_opcodes():
                if tag == "equal":
                    for i, j in zip(range(i1, i2), range(j1, j2)):
                        st = chars[i]
                        font = self._pick(st["font"], text[j]) or (self._font(st["font"]) if text[j] == " " else self._extra(st["font"], text[j]))
                        placed.append((text[j], st, font, t[i] + shift))
                    continue
                pen = orig_t(i1) + shift
                k = i1 if tag == "replace" else max(i1 - 1, 0)
                if tag == "insert" and i1 < len(chars) and old[k] == " ":
                    k = i1  # typing at the start of a word takes that word's style
                st = chars[min(k, len(chars) - 1)]
                for j in range(j1, j2):
                    ch = text[j]
                    font = whole.get(j) or self._pick(st["font"], ch)
                    if font is None and not ch.isspace():
                        font = self._extra(st["font"], ch)
                    placed.append((ch, st, font, pen))
                    pen += nominal(ch, st, font)
                shift = pen - orig_t(i2)

            if placed and tb.get("align") in ("center", "right"):
                ch, st, font, off = placed[-1]
                grow = off + nominal(ch, st, font) - orig_t(len(chars))
                k = grow if tb["align"] == "right" else grow / 2
                placed = [(c, s, f, o - k) for c, s, f, o in placed]

            last = max((i for i, c in enumerate(old) if not c.isspace()), default=0)
            right, left = chars[last]["bbox"][2], start.x
            twins = sum(1 for other, _ in self.lines if other is not chars and abs(other[0]["origin"][0] - left) < 1
                        and abs(max((c["bbox"][2] for c in other if c["c"].strip()), default=0) - right) < .6)
            ink = [i for i, p in enumerate(placed) if not p[0].isspace()]
            if twins >= 2 and ink and tb.get("align") not in ("center", "right"):
                ch, st, font, off = placed[ink[-1]]
                delta = orig_t(last) + nominal(old[last], chars[last], self._font(chars[last]["font"])) - off - nominal(ch, st, font)
                gaps = [i for i in range(ink[0], ink[-1]) if placed[i][0] == " "]
                usual = .25 * st["size"]
                natural = median(spaces) if spaces else usual
                if gaps and .8 * usual <= natural + delta / len(gaps) <= max(3.5 * usual, 1.7 * natural):
                    placed = [(c, s, f, o + delta / len(gaps) * sum(g < i for g in gaps)) for i, (c, s, f, o) in enumerate(placed)]

            for ch, st, font, off in placed:
                if font is None or (ch == " " and (not isinstance(font, _Font) or ch not in font.chars)):
                    continue
                spans = self.trace.get((round(st["origin"][0], 1), round(st["origin"][1], 1)), [])
                paint = self._paint(st, spans, new_color)
                pos = start + pymupdf.Point(dx, dy) * (off * scale) + pymupdf.Point(-dy, dx) * (extra_down * scale)
                pos += (start - base0) * (scale - 1) + shift_box
                out.append((font, font.hex(ch), pos, (dx, dy), st["size"] * scale, hs, paint))
        return out

    def _paint(self, st, spans, new_color):
        span = spans[0] if spans else None
        comps = tuple(span["color"]) if span else tuple(((st["color"] >> s) & 255) / 255 for s in (16, 8, 0))
        if new_color:
            comps = tuple(int(new_color.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4))
        types = {s["type"] for s in spans}
        mode = 2 if {0, 1} <= types else 1 if types == {1} else 0
        nums = " ".join(f"{v:.5f}" for v in comps)
        op = {1: ("g", "G"), 3: ("rg", "RG"), 4: ("k", "K")}[len(comps)]
        width = next((s.get("linewidth", 1) * s["size"] for s in spans if s["type"] == 1), 0)
        return (f"{nums} {op[0]} {nums} {op[1]} {mode} Tr {width or 1:.3f} w", span["opacity"] if span else 1.0)

    def erase(self, line_sets):
        """Remove only the original glyphs: tiny per-glyph redactions, no fill, images/graphics untouched."""
        for lines in line_sets:
            for chars, _ in lines:
                for c in chars:
                    if c["c"].strip():
                        x, y = (c["bbox"][0] + c["bbox"][2]) / 2, (c["bbox"][1] + c["bbox"][3]) / 2
                        self.page.add_redact_annot(pymupdf.Rect(x - .2, y - .2, x + .2, y + .2), fill=False)
        links = self.page.get_links()
        self.page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
        left = [l["from"] for l in self.page.get_links()]
        for link in links:
            if link["from"] not in left:
                self.page.insert_link(link)

    def _resource(self, category, name, value):
        doc, x, prefix = self.doc, self.page.xref, "Resources/"
        t, v = doc.xref_get_key(x, "Resources")
        if t == "null":
            p = x
            while t == "null":
                p = int(doc.xref_get_key(p, "Parent")[1].split()[0])
                t, v = doc.xref_get_key(p, "Resources")
            doc.xref_set_key(x, "Resources", v)
        if t == "xref":
            x, prefix = int(v.split()[0]), ""
        t, v = doc.xref_get_key(x, prefix + category)
        if t == "xref":
            doc.xref_set_key(int(v.split()[0]), name, value)
        else:
            doc.xref_set_key(x, f"{prefix}{category}/{name}", value)

    def write(self, glyphs, block_opacity=1.0):
        if not glyphs:
            return
        inverse = ~self.page.transformation_matrix
        ops = []
        for font, code, pos, (dx, dy), size, hs, (paint, alpha) in glyphs:
            p = pos * inverse
            alpha = round(alpha * block_opacity, 3)
            gs = f"SqA{int(alpha * 1000)}"
            self._resource("ExtGState", gs, f"<</ca {alpha}/CA {alpha}>>")
            self._resource("Font", f"SqF{font.xref}", f"{font.xref} 0 R")
            ops.append(f"q /{gs} gs {paint} BT /SqF{font.xref} {size:.4f} Tf {hs * 100:.3f} Tz "
                       f"{dx:.6f} {-dy:.6f} {dy:.6f} {dx:.6f} {p.x:.4f} {p.y:.4f} Tm <{code}> Tj ET Q")
        self.page.wrap_contents()
        xref = self.doc.get_new_xref()
        self.doc.update_object(xref, "<<>>")
        self.doc.update_stream(xref, "\n".join(ops).encode())
        refs = " ".join(f"{c} 0 R" for c in self.page.get_contents() + [xref])
        self.doc.xref_set_key(self.page.xref, "Contents", f"[{refs}]")


def apply_text_edits(page, text_blocks, warnings):
    """Handle changed PDF text blocks. Returns copies with `_done` / `_baseline` set for the caller."""
    rw, result, erase, writes = None, [], [], []
    for tb in text_blocks:
        tb = dict(tb)
        result.append(tb)
        r = tb.get("origRect")
        if not r or not (tb.get("modified") or tb.get("deleted") or tb.get("coverOriginal")):
            continue
        same_style = all(tb.get(k) == tb.get("orig" + k[0].upper() + k[1:], tb.get(k))
                         for k in ("fontFamily", "fontWeight", "bold", "italic"))
        unchanged = (same_style and not tb.get("deleted") and not tb.get("force")
                     and tb.get("text") == tb.get("origText") and tb.get("color") == tb.get("origColor")
                     and tb.get("fontSize") == tb.get("origFontSize") and tb.get("opacity", 1) == 1
                     and abs(tb.get("x", r["x"]) - r["x"]) < .5 and abs(tb.get("y", r["y"]) - r["y"]) < .5)
        if unchanged:
            tb["_done"] = True
            continue
        rw = rw or Rewriter(page.parent, page, warnings)
        lines = rw.lines_in(r)
        if not lines or rw.invisible(lines):
            continue  # scanned page: caller covers and redraws as before
        erase.append(lines)
        if tb.get("deleted"):
            tb["_done"] = True
            continue
        dx, dy = lines[0][1]
        same_angle = abs(math.degrees(math.atan2(dy, dx)) - float(tb.get("rotation") or 0)) < 1.5
        if same_style and same_angle:
            writes.append((rw.plan(tb, lines), float(tb.get("opacity", 1))))
            tb["_done"] = True
        else:  # user picked another font/angle: keep the original baseline
            tb["_removed"] = True
            tb["_baseline"] = lines[0][0][0]["origin"][1] - r["y"]
    if erase:
        rw.erase(erase)
        for glyphs, opacity in writes:
            rw.write(glyphs, opacity)
    return result
