"""Exported tables as PDF: the rows and columns someone chose in the export window.

The browser sends the table as it should read, with translated headings and formatted dates and
money, because the page's search and filters, and the choice of rows and columns, live there.
The table holds only what that person already sees, and every value prints as escaped text.
Printing takes about a millisecond a cell, so a PDF is limited to 1,000 rows of at most 20
columns, which keeps the shared printer (crm/printing.py) free for receipts. Column widths,
page orientation and text size follow the text in the table (``layout``).
"""
from __future__ import annotations

import re
import unicodedata
from datetime import datetime
from functools import lru_cache
from pathlib import Path

from . import files, signatures
from .printing import PDF, our_logo, print_pdf, templates

# Export kinds (ui/src/lib/dataTransfer.js) and the file name each one gets.
KINDS = {"clients": "clients", "contacts": "contacts", "engagements": "services", "tasks": "tasks",
         "billing": "billing", "reservations": "consultations"}
LANGUAGES = {"en", "km", "zh-CN"}
TYPES = {"text", "date", "number", "money"}
MAX_ROWS = 1000
MAX_COLUMNS = 20
MAX_SECTIONS = 2
MAX_CELL = 1000
UNREADABLE = "This export could not be read. Try again."
TOO_MANY_ROWS = "A PDF can hold up to 1,000 rows. Choose fewer rows, or export to Excel."

# Column widths are measured with the fonts the API image prints with (core-system/Dockerfile),
# in em. export.html uses the same page margins and cell padding.
FONTS = Path("/usr/local/share/fonts/helot")
PAGE_MM = {False: 210 - 24, True: 297 - 24}
SIZES = (9, 8, 7, 6.5, 6)
LONGEST_WORD = 13.0  # em; a longer word, such as a long email address, wraps when the page has no room for it
LONGEST_LINE = 27.0


class ExportError(ValueError):
    """A request that cannot be printed; the message is shown to the person exporting."""


def _text(value, limit: int) -> str:
    if value is None:
        return ""
    if isinstance(value, bool) or not isinstance(value, (str, int, float)):
        raise ExportError(UNREADABLE)
    text = str(value)
    return text if len(text) <= limit else text[:limit - 1] + "…"


def checked(payload) -> dict:
    """The table to print, or ExportError: a title, a subtitle, and one or two sections."""
    if not isinstance(payload, dict) or payload.get("kind") not in KINDS:
        raise ExportError(UNREADABLE)
    title = _text(payload.get("title"), 120).strip()
    subtitle = _text(payload.get("subtitle"), 300).strip()
    sections = payload.get("sections")
    if not title or not isinstance(sections, list) or not 1 <= len(sections) <= MAX_SECTIONS:
        raise ExportError(UNREADABLE)
    if not all(isinstance(section, dict) and isinstance(section.get("rows"), list) for section in sections):
        raise ExportError(UNREADABLE)
    # Counted before reading any row, so an oversized table is refused at once.
    if sum(len(section["rows"]) for section in sections) > MAX_ROWS:
        raise ExportError(TOO_MANY_ROWS)
    result = []
    for section in sections:
        columns, rows = section.get("columns"), section["rows"]
        if not isinstance(columns, list) or not 1 <= len(columns) <= MAX_COLUMNS or not rows:
            raise ExportError(UNREADABLE)
        heads = []
        for column in columns:
            header = _text(column.get("header"), 80).strip() if isinstance(column, dict) else ""
            if not header:
                raise ExportError(UNREADABLE)
            heads.append({"header": header, "type": column.get("type") if column.get("type") in TYPES else "text",
                          "wrap": column.get("wrap") is not False})
        body = []
        for row in rows:
            if not isinstance(row, list) or len(row) != len(heads):
                raise ExportError(UNREADABLE)
            body.append([_text(cell, MAX_CELL) for cell in row])
        result.append({"title": _text(section.get("title"), 120).strip(), "columns": heads, "rows": body})
    language = payload.get("language") if payload.get("language") in LANGUAGES else "en"
    return {"kind": payload["kind"], "language": language, "title": title, "subtitle": subtitle, "sections": result}


@lru_cache(maxsize=1)
def _advances() -> dict:
    """Latin and Khmer character widths in em, regular and bold, read from the fonts once."""
    from fontTools.ttLib import TTFont
    widths = {False: {}, True: {}}
    for family, codes in (("NotoSans", range(32, 127)), ("NotoSansKhmer", range(0x1780, 0x1800))):
        for bold in (False, True):
            path = FONTS / f"{family}-{'Bold' if bold else 'Regular'}.ttf"
            if not path.exists():
                continue
            font = TTFont(path, lazy=True)
            cmap, metrics, unit = font.getBestCmap(), font["hmtx"], font["head"].unitsPerEm
            widths[bold].update({chr(code): metrics[cmap[code]][0] / unit for code in codes if code in cmap})
            font.close()
    return widths


def _padding(size: float) -> float:
    """A cell's left and right padding together, in mm: less in small print, for more text."""
    return 2.8 if size >= 8 else 2.0


def _span(text: str, bold: bool = False) -> float:
    """How wide text prints on one line, in em, with a little room to spare."""
    advances = _advances()[bold]
    width, subscript = 0.0, False
    for char in text:
        if subscript:  # a Khmer consonant after the coeng sign prints under the one before
            subscript = False
            continue
        if char == "\u17d2":
            subscript = True
            continue
        advance = advances.get(char)
        if advance is None:
            if unicodedata.category(char) in ("Mn", "Me", "Cf"):
                continue
            # Chinese prints a full em wide; anything else the fonts miss, about an average letter.
            advance = 1.0 if unicodedata.east_asian_width(char) in ("W", "F") else 0.6
        width += advance
    return width * 1.03 + 0.3


# Captured, so splitting on it keeps the Khmer runs.
KHMER_RUN = re.compile("([\u1780-\u17ff\u19e0-\u19ff]+)")


def _syllables(run: str) -> list[str]:
    """A run of Khmer cut before each letter cluster that carries a vowel.

    Khmer has no spaces between words, and the printer otherwise breaks it anywhere, even
    between a letter and the one written under it. A cluster is a letter with any letters
    written under it (after the coeng sign) and its vowel signs and marks. Cutting only before
    a cluster with a vowel keeps a syllable's final letters with it: ក្រុម|ហ៊ុន, not ក្រុមហ៊ុ|ន.
    """
    clusters = []
    for char in run:
        if clusters and not ("\u1780" <= char <= "\u17b3" and not clusters[-1].endswith("\u17d2")):
            clusters[-1] += char
        else:
            clusters.append(char)
    syllables = []
    for cluster in clusters:
        voiced = "\u17a3" <= cluster[0] <= "\u17b3" or any("\u17b6" <= char <= "\u17c5" for char in cluster)
        if syllables and not voiced:
            syllables[-1] += cluster
        else:
            syllables.append(cluster)
    return syllables


def _breakable(text: str) -> str:
    """Text with a zero-width space where a Khmer line may wrap, for the printer to wrap there."""
    return KHMER_RUN.sub(lambda match: "\u200b".join(_syllables(match.group())), text)


def _pieces(text: str) -> list[str]:
    """The parts of text a column should fit whole: words, and in Khmer and Chinese, which have
    no spaces between words, three syllables or two characters, the usual length of a word."""
    pieces = []
    for word in text.split():
        if word.isascii():
            pieces.append(word)
            continue
        parts = []
        for index, run in enumerate(KHMER_RUN.split(word)):
            if index % 2:
                parts += [(syllable, "khmer") for syllable in _syllables(run)]
                continue
            for char in run:
                if unicodedata.east_asian_width(char) in ("W", "F"):
                    parts.append((char, "wide"))
                elif parts and parts[-1][1] == "other":
                    parts[-1] = (parts[-1][0] + char, "other")
                else:
                    parts.append((char, "other"))
        piece, kind, count = "", None, 0
        for part, part_kind in parts:
            if part_kind == kind and count >= {"khmer": 3, "wide": 2}.get(kind, float("inf")):
                pieces.append(piece)
                piece, count = "", 0
            piece += part
            count = count + 1 if part_kind == kind else 1
            kind = part_kind
        pieces.append(piece)
    return pieces


def _measure(section: dict) -> list[tuple[float, float, float]]:
    """Each column's (narrowest, widest, longest word) width in em.

    Narrowest is its longest word, up to LONGEST_WORD, so one long address or link cannot take
    a page's width; longest word is the same without that limit, for room to spare. Widest is
    its longest text. Dates, numbers, amounts and columns marked ``"wrap": false`` count as one
    word, so they never break across lines. Text typed on several lines counts as one long
    line, because each of its lines wraps on its own.
    """
    widths = []
    for index, column in enumerate(section["columns"]):
        word = max((_span(piece, bold=True) for piece in _pieces(column["header"])), default=1.0)
        widest = min(_span(column["header"], bold=True), 9.0)
        whole = column["type"] != "text" or not column["wrap"]
        for row in section["rows"]:
            spans = [_span(line) for line in row[index].split("\n") if line]
            if not spans:
                continue
            if whole:
                word = max(word, *spans)
                widest = max(widest, *spans)
            else:
                word = max(word, *(_span(piece) for piece in _pieces(row[index])))
                widest = max(widest, sum(spans))
        word = min(word, LONGEST_LINE)
        widths.append((min(word, LONGEST_WORD), min(max(widest, word), LONGEST_LINE), word))
    return widths


def _room(landscape: bool, size: float, columns: int) -> float:
    """Em that fit across the page between the cells' padding."""
    return (PAGE_MM[landscape] - columns * _padding(size)) / (size * 25.4 / 72)


def _balance(widths: list[tuple[float, float, float]], room: float) -> tuple[float, list[float], bool]:
    """The fewest lines the tallest cell needs, column widths (em) that fill the room, and
    whether every word fits whole.

    Words longer than LONGEST_WORD, such as long email addresses, get their full width when
    all of them fit, and wrap otherwise. Long text spreads over a few lines in every column
    rather than many in one. Lines is infinite when even the narrowest widths do not fit, and
    the columns then get those widths.
    """
    words = [word for _, _, word in widths]
    whole = sum(words) <= room
    lows = words if whole else [low for low, _, _ in widths]
    if sum(lows) > room:
        return float("inf"), lows, False
    # Words rarely fill a line, so a cell wrapped onto more lines needs a little more room. By
    # 200 lines every column is down to its narrowest, which the check above showed fits.
    for lines in range(1, 201):
        need = [high if lines == 1 else max(low, high / lines * 1.15) for low, (_, high, _) in zip(lows, widths)]
        if sum(need) <= room:
            break
    else:
        need = lows
    # Room to spare goes to the columns that wrap, in proportion to what each still lacks.
    short = [high - width for width, (_, high, _) in zip(need, widths)]
    if sum(short) > 0:
        share = min((room - sum(need)) / sum(short), 1.0)
        need = [width + gap * share for width, gap in zip(need, short)]
    spare = room - sum(need)
    return lines, [width + spare * width / sum(need) for width in need], whole


def layout(sections: list[dict]) -> dict:
    """Page orientation, text size and column shares (percent) for the sections.

    Portrait when every cell fits on one line. Otherwise landscape, at the largest text size
    at which no row needs more than two lines and no word breaks; failing that, at which no
    row needs more than two lines; failing that, at the size that needs the fewest lines.
    """
    measured = [_measure(section) for section in sections]

    def fit(landscape, size):
        results = [_balance(widths, _room(landscape, size, len(widths))) for widths in measured]
        return max(lines for lines, _, _ in results), all(whole for _, _, whole in results)

    if fit(False, SIZES[0])[0] == 1:
        landscape, size = False, SIZES[0]
    else:
        landscape = True
        fits = {size: fit(True, size) for size in SIZES}
        size = next((size for size in SIZES if fits[size][0] <= 2 and fits[size][1]), None)
        if size is None:
            size = next((size for size in SIZES if fits[size][0] <= 2), None)
        if size is None:
            size = min(SIZES, key=lambda size: (fits[size][0], -size))
    for section, widths in zip(sections, measured):
        _, chosen, _ = _balance(widths, _room(landscape, size, len(widths)))
        printed = [width * size * 25.4 / 72 + _padding(size) for width in chosen]
        for column, width in zip(section["columns"], printed):
            column["share"] = round(width / sum(printed) * 100, 3)
    return {"landscape": landscape, "size": size, "padding": _padding(size) / 2}


def render_html(document: dict, signature: dict | None = None) -> str:
    sections = document["sections"]
    shape = layout(sections)
    printed = [{**section, "columns": [{**column, "header": _breakable(column["header"])} for column in section["columns"]],
                "rows": [[_breakable(cell) for cell in row] for row in section["rows"]]} for section in sections]
    return templates().get_template("export.html").render(
        our_logo=our_logo(), language=document["language"], title=document["title"],
        subtitle=document["subtitle"], sections=printed,
        signature=signatures.printed(signature, document["language"]), **shape,
    )


def export_pdf(payload, user: dict) -> files.FileBody:
    """The PDF of the requested table, named like the Excel and CSV exports, signed by ``user`` when asked."""
    from .repository import TZ
    document = checked(payload)
    signature = signatures.sign(user, payload.get("signature"))
    name = f"helot-{KINDS[document['kind']]}-{datetime.now(TZ).date().isoformat()}{'-signed' if signature else ''}.pdf"
    return files.FileBody(name, content=print_pdf(render_html(document, signature)), content_type=PDF)
