"""A person's handwritten signature on the PDFs they export.

Staff draw or upload a signature when they export a PDF, and may keep it for next time. It prints
above the name on their account, so nobody can sign as someone else, with the title they typed and
the time in Cambodia. This is a visible signature, not a certificate that a PDF reader verifies.
A kept signature is read only for the account it belongs to.
"""
from __future__ import annotations

import base64
from datetime import datetime
from io import BytesIO

from . import photos
from .database import get_connection

SIZE = (900, 300)
MAX_TITLE = 80
UNREADABLE = "This signature could not be read. Sign again."
# Words on the PDF. Invoices and receipts are in English; exported tables are in the reader's language.
WORDS = {
    "en": {"by": "Signed by", "on": "Signed on {} (Cambodia time)", "time": "{0.day} {0:%b %Y} at {0:%H:%M}",
           # Only for invoices and receipts kept in Files, which print again after a change (crm/billing_files.py).
           "changed": "Updated after signing. Details as of {}."},
    "km": {"by": "ចុះហត្ថលេខាដោយ", "on": "ចុះហត្ថលេខានៅ {} (ម៉ោងនៅកម្ពុជា)", "time": "{0:%d/%m/%Y %H:%M}"},
    "zh-CN": {"by": "签署人", "on": "签署时间：{}（柬埔寨时间）", "time": "{0:%Y-%m-%d %H:%M}"},
}


def process(data: str) -> str:
    """A drawn or uploaded signature (base64) as a PNG (base64), cut to its ink. Raises ValueError when blank."""
    from PIL import Image, ImageChops
    picture = photos.open_image(data, "Choose a signature picture up to 5 MB.")
    paper = Image.new("RGBA", picture.size, (255, 255, 255, 255))
    paper.alpha_composite(picture)
    flat = paper.convert("RGB")
    # Anything clearly darker than the paper counts as ink, so a faint photo background does not.
    ink = ImageChops.invert(flat.convert("L")).point(lambda value: 255 if value > 60 else 0).getbbox()
    if not ink:
        raise ValueError("Sign in the box first.")
    signature = flat.crop(ink)
    signature.thumbnail(SIZE, Image.Resampling.LANCZOS)
    output = BytesIO()
    signature.save(output, format="PNG", optimize=True)
    return base64.b64encode(output.getvalue()).decode("ascii")


def _url(image: str) -> str:
    return "data:image/png;base64," + image


def _row(conn, user_id: str):
    return conn.execute("SELECT image_data, title FROM user_signatures WHERE user_id = ?", (user_id,)).fetchone()


def saved(user_id: str) -> dict | None:
    """The account's kept signature, or None."""
    with get_connection(snapshot=True) as conn:
        row = _row(conn, user_id)
    return {"image": _url(row["image_data"]), "title": row["title"]} if row else None


def forget(user_id: str) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM user_signatures WHERE user_id = ?", (user_id,))


def sign(user: dict, payload) -> dict | None:
    """What to print for ``payload`` ({"image"?, "title", "save"}), or None for an unsigned PDF.

    Without an image the kept signature is used. ``save`` keeps this signature and title.
    """
    from .repository import TZ
    if payload is None:
        return None
    if not isinstance(payload, dict) or not isinstance(payload.get("title", ""), str):
        raise ValueError(UNREADABLE)
    title = " ".join(payload.get("title", "").split())
    if len(title) > MAX_TITLE:
        raise ValueError("Use up to 80 characters for the title.")
    if payload.get("image"):
        image = process(payload["image"])
    else:
        with get_connection(snapshot=True) as conn:
            row = _row(conn, user["id"])
        if not row:
            raise ValueError("Sign in the box first.")
        image = row["image_data"]
    if payload.get("save") is True:
        with get_connection() as conn:
            conn.execute("""
                INSERT INTO user_signatures (user_id, image_data, title) VALUES (?, ?, ?)
                ON CONFLICT (user_id) DO UPDATE SET image_data = excluded.image_data, title = excluded.title
            """, (user["id"], image, title))
    return {"image": _url(image), "name": user["name"], "title": title, "at": datetime.now(TZ)}


def printed(signature: dict | None, language: str = "en") -> dict | None:
    """The signature block for document_assets/signature.html, in the document's language."""
    from .repository import TZ
    if not signature:
        return None
    words = WORDS[language]
    return {**signature, "by": words["by"], "on": words["on"].format(words["time"].format(signature["at"])),
            "changed": words["changed"].format(words["time"].format(datetime.now(TZ))) if signature.get("changed") else ""}
