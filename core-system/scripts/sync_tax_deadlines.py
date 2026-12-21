"""Import the published GDT due dates into the staff calendar."""

import argparse
from datetime import datetime, timezone
from html.parser import HTMLParser
import logging
import re
import time
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import NAMESPACE_URL, uuid5

from crm.tax_calendar import SOURCE_URL
MAX_PAGES = 30
MAX_PAGE_BYTES = 2 * 1024 * 1024
REFRESH_INTERVAL = 24 * 60 * 60
RETRY_INTERVAL = 60 * 60
LOGGER = logging.getLogger(__name__)


def clean_text(value):
    return " ".join(value.replace("\u200b", "").replace("\ufeff", "").split())


class DeadlineTable(HTMLParser):
    """Read the desktop table once. The site's mobile cards duplicate those rows."""

    def __init__(self):
        super().__init__()
        self.in_table = False
        self.cells = None
        self.cell = None
        self.tables = 0
        self.rows = []
        self.last_page = 1
        self.disabled_page_item = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = (attrs.get("class") or "").split()
        if tag == "table" and "tbl-m-display" in classes:
            self.in_table = True
            self.tables += 1
        if self.in_table:
            if tag == "tr":
                self.cells = []
            elif tag in ("th", "td") and self.cells is not None:
                self.cell = []
        if tag == "li":
            self.disabled_page_item = "disabled" in classes
        if tag == "a" and "page-link" in classes and not self.disabled_page_item:
            page = re.fullmatch(r"/en/upcoming-date/page/([0-9]{1,3})", attrs.get("href") or "")
            if page:
                self.last_page = max(self.last_page, int(page[1]))

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag == "li":
            self.disabled_page_item = False
        if not self.in_table:
            return
        if tag in ("th", "td") and self.cell is not None:
            self.cells.append(clean_text("".join(self.cell)))
            self.cell = None
        elif tag == "tr" and self.cells is not None:
            self.rows.append(self.cells)
            self.cells = None
        elif tag == "table":
            self.in_table = False


class GdtRedirects(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        if not re.fullmatch(re.escape(SOURCE_URL) + r"(?:/page/[1-9][0-9]*)?", newurl):
            raise ValueError("The GDT deadline page redirected outside its expected address.")
        return super().redirect_request(request, fp, code, msg, headers, newurl)


def fetch_page(url):
    request = Request(url, headers={"User-Agent": "HelotCRM/1.0 (Cambodia GDT calendar)", "Accept": "text/html"})
    with build_opener(GdtRedirects()).open(request, timeout=12) as response:
        data = response.read(MAX_PAGE_BYTES + 1)
        if len(data) > MAX_PAGE_BYTES or response.headers.get_content_type() != "text/html":
            raise ValueError("The GDT response is not a supported HTML page.")
        return data.decode(response.headers.get_content_charset() or "utf-8")


def parse_page(html):
    parser = DeadlineTable()
    parser.feed(html)
    parser.close()
    if parser.tables != 1 or not parser.rows or parser.rows[0] != ["No", "Title", "Due Dates"]:
        raise ValueError("The GDT deadline table is missing or has changed.")
    rows = []
    for cells in parser.rows[1:]:
        if len(cells) != 3 or not re.fullmatch(r"[0-9]+", cells[0]) or not 0 < len(cells[1]) <= 500:
            raise ValueError("An invalid row was found in the GDT deadline table.")
        number, title, due = cells
        rows.append((int(number), title, datetime.strptime(due, "%B %d, %Y").date().isoformat()))
    if not rows:
        raise ValueError("The GDT deadline table is empty.")
    return rows, parser.last_page


def scrape():
    deadlines = {}
    expected_number = 1
    page_number = 1
    last_page = 1
    while page_number <= last_page:
        url = SOURCE_URL if page_number == 1 else f"{SOURCE_URL}/page/{page_number}"
        rows, reported_pages = parse_page(fetch_page(url))
        if reported_pages > MAX_PAGES or (page_number > 1 and reported_pages != last_page):
            raise ValueError("The GDT page count changed or exceeded the import limit.")
        last_page = reported_pages
        for number, title, due in rows:
            if number != expected_number:
                raise ValueError("The GDT result order changed during import.")
            expected_number += 1
            # Numbering changes when the source adds rows. The normalized title and date
            # are stable for duplicate entries across the source pages.
            key = (title.casefold(), due)
            if key not in deadlines:
                deadline_id = uuid5(NAMESPACE_URL, f"{SOURCE_URL}#{key[0]}|{due}")
                deadlines[key] = {"id": str(deadline_id), "title": title, "due_date": due}
        page_number += 1
        if page_number <= last_page:
            time.sleep(0.35)
    return list(deadlines.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Print the count without writing to PostgreSQL.")
    mode.add_argument("--watch", action="store_true", help="Refresh daily and retry failed imports hourly.")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    errors = (OSError, ValueError, LookupError)
    if not args.dry_run:
        from psycopg import Error

        from crm.tax_calendar import replace_deadlines

        errors += (Error,)

    while True:
        try:
            fetched_at = datetime.now(timezone.utc)
            deadlines = scrape()
            if args.dry_run:
                dates = [record["due_date"] for record in deadlines]
                LOGGER.info("Read %d government deadlines from %s to %s.", len(dates), min(dates), max(dates))
            elif replace_deadlines(deadlines, fetched_at):
                LOGGER.info("Published %d government deadlines.", len(deadlines))
            else:
                LOGGER.info("An import that started later already published this feed.")
            delay = REFRESH_INTERVAL
        except errors as exc:
            LOGGER.error("GDT sync failed: %s", exc)
            if not args.watch:
                return 1
            delay = RETRY_INTERVAL
        if not args.watch:
            return 0
        time.sleep(delay)


if __name__ == "__main__":
    raise SystemExit(main())
