"""HTML documents printed as PDF with WeasyPrint: invoices, receipts and exported tables.

The API image has Noto Sans, Noto Sans Khmer and Droid Sans Fallback, so Khmer and Chinese text
prints correctly. A document loads nothing from outside: images are ``data:`` URLs, and every
other address is refused. Templates live in ``document_assets/`` and are autoescaped.
``document_assets/shalom-logo.png`` is a copy of ``ui/src/assets/logo.webp``.
"""
from __future__ import annotations

import base64
import threading
from functools import lru_cache
from pathlib import Path

ASSETS = Path(__file__).with_name("document_assets")
PDF = "application/pdf"
# Documents print one at a time rather than relying on thread safety in WeasyPrint, Pango and
# fontconfig. Exported tables are limited in size (crm/export_documents.py) so none holds it long.
_PRINTING = threading.Lock()


def cents(value) -> int:
    return round(float(value or 0) * 100)


def money(value) -> str:
    amount = cents(value)
    return f"{'-' if amount < 0 else ''}${abs(amount) / 100:,.2f}"


def day(value) -> str:
    """'2026-12-20' or '20 Dec 2026' as '20 Dec 2026'."""
    from .repository import parse_date
    parsed = parse_date(value) if isinstance(value, str) else None
    return f"{parsed.day} {parsed:%b %Y}" if parsed else (value or "—")


@lru_cache(maxsize=1)
def templates():
    from jinja2 import Environment, FileSystemLoader, select_autoescape
    environment = Environment(loader=FileSystemLoader(ASSETS), autoescape=select_autoescape(["html"]),
                              trim_blocks=True, lstrip_blocks=True)
    environment.filters.update(money=money, day=day)
    return environment


@lru_cache(maxsize=1)
def our_logo() -> str:
    return "data:image/png;base64," + base64.b64encode((ASSETS / "shalom-logo.png").read_bytes()).decode("ascii")


def print_pdf(*documents: str) -> bytes:
    """One PDF of the HTML documents in order. Each starts on a new page and numbers its own pages."""
    from weasyprint import HTML
    from weasyprint.urls import URLFetcher
    with _PRINTING:
        fetcher = URLFetcher(allowed_protocols={"data"})
        printed = [HTML(string=html, url_fetcher=fetcher).render() for html in documents]
        return printed[0].copy([page for document in printed for page in document.pages]).write_pdf()
