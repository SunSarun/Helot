import unittest
from unittest.mock import patch

from scripts import sync_tax_deadlines as sync


def page_html(number, title, due, *, last_page):
    return f"""
        <table class="tbl-m-display">
          <tr><th>No</th><th>Title</th><th>Due Dates</th></tr>
          <tr><td>{number}</td><td><span>{title}</span></td><td>{due}</td></tr>
        </table>
        <li><a class="page-link" href="/en/upcoming-date/page/{last_page}">Last</a></li>
        <li class="page-item disabled">
          <a class="page-link" href="/en/upcoming-date/page/{last_page + 1}">Next</a>
        </li>
    """


class TaxDeadlineParserTest(unittest.TestCase):
    def test_keep_published_dates_and_ignore_disabled_pagination(self):
        first = page_html(1, "Example&#8203; filing Manual", "February 29, 2028", last_page=2)
        second = page_html(2, "Example filing Online", "March 6, 2028", last_page=2)
        with patch.object(sync, "fetch_page", side_effect=[first, second]) as fetch, patch.object(sync.time, "sleep"):
            records = sync.scrape()
        self.assertEqual(fetch.call_count, 2)
        self.assertEqual([row["due_date"] for row in records], ["2028-02-29", "2028-03-06"])
        self.assertEqual([row["title"] for row in records], ["Example filing Manual", "Example filing Online"])

    def test_repeated_page_stops_import(self):
        first = page_html(1, "Example filing", "March 6, 2028", last_page=2)
        with patch.object(sync, "fetch_page", return_value=first), patch.object(sync.time, "sleep"):
            with self.assertRaisesRegex(ValueError, "order changed"):
                sync.scrape()
