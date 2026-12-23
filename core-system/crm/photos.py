"""Profile pictures for accounts and logos for client companies.

Both are stored as 256 x 256 WebP images (base64 text) and reach the browser through
``GET /api/photos/{users|clients}/{id}?v=<version>``. The API serves them as downloads
like every stored file; the UI checks the bytes and shows them from a blob URL. The
version is a hash prefix of the image, so a new picture gets a new URL.
"""
from __future__ import annotations

import base64
import binascii
from io import BytesIO

from .access import USER
from .database import get_connection

MAX_BYTES = 5 * 1024 * 1024
SIZE = (256, 256)


def open_image(data: str, size_error: str):
    """An uploaded JPG, PNG or WebP (base64) as an upright RGBA picture, or ValueError with a message to show."""
    from PIL import Image, ImageOps
    image_error = "Choose a valid JPG, PNG, or WebP image."
    if not isinstance(data, str):
        raise ValueError(image_error)
    if len(data) > 4 * ((MAX_BYTES + 2) // 3):
        raise ValueError(size_error)
    try:
        original = base64.b64decode(data, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError(image_error) from exc
    if len(original) > MAX_BYTES:
        raise ValueError(size_error)
    try:
        with Image.open(BytesIO(original), formats=("JPEG", "PNG", "WEBP")) as source:
            if source.width * source.height > 20_000_000:
                raise ValueError("Choose a picture with up to 20 megapixels.")
            ImageOps.exif_transpose(source, in_place=True)
            return source.convert("RGBA")
    except Image.DecompressionBombError as exc:
        raise ValueError("Choose a picture with up to 20 megapixels.") from exc
    except (OSError, SyntaxError) as exc:
        raise ValueError(image_error) from exc


def process(data: str, *, logo: bool = False) -> str:
    """Validate an uploaded JPG, PNG or WebP (base64) and return the stored WebP (base64).

    Portraits are cropped to fill the square. Logos keep their whole shape on a white
    square, so a wide logo is not cut off.
    """
    from PIL import Image, ImageOps
    source = open_image(data, "Choose a logo up to 5 MB." if logo else "Choose a profile picture up to 5 MB.")
    if logo:
        artwork = ImageOps.contain(source, (224, 224), Image.Resampling.LANCZOS)
        square = Image.new("RGBA", SIZE, (255, 255, 255, 255))
        square.alpha_composite(artwork, ((SIZE[0] - artwork.width) // 2, (SIZE[1] - artwork.height) // 2))
        result = square.convert("RGB")
    else:
        result = ImageOps.fit(source, SIZE, Image.Resampling.LANCZOS)
    output = BytesIO()
    result.save(output, format="WEBP", quality=84)
    return base64.b64encode(output.getvalue()).decode("ascii")


def url(kind: str, record_id: str, version: str | None) -> str:
    """The API path the UI loads a picture from, or "" when there is none."""
    return f"/photos/{kind}/{record_id}?v={version}" if version else ""


def user_versions(conn) -> dict[str, str]:
    return {row["user_id"]: row["version"] for row in conn.execute(
        "SELECT user_id, left(md5(image_data), 12) AS version FROM user_profile_photos")}


def client_versions(conn) -> dict[str, str]:
    return {row["client_id"]: row["version"] for row in conn.execute(
        "SELECT client_id, left(md5(image_data), 12) AS version FROM client_logos")}


def user_owner(conn, user_id: str):
    """``(role, company id)`` of a live account, or None."""
    row = conn.execute("""
        SELECT u.role, m.client_id FROM users u LEFT JOIN portal_memberships m ON m.user_id = u.id
        WHERE u.id = ? AND u.deleted_at IS NULL
    """, (user_id,)).fetchone()
    return (row["role"], row["client_id"] or "") if row else None


def read(conn, kind: str, record_id: str) -> bytes | None:
    if kind == "users":
        row = conn.execute("SELECT image_data FROM user_profile_photos WHERE user_id = ?", (record_id,)).fetchone()
    else:
        row = conn.execute("""
            SELECT l.image_data FROM client_logos l JOIN clients c ON c.id = l.client_id
            WHERE l.client_id = ? AND c.deleted_at IS NULL
        """, (record_id,)).fetchone()
    return base64.b64decode(row["image_data"]) if row else None


def save_logo(conn, client_id: str, data: str) -> None:
    """Store a processed logo, or remove it when ``data`` is empty."""
    if data:
        conn.execute("""
            INSERT INTO client_logos (client_id, image_data) VALUES (?, ?)
            ON CONFLICT (client_id) DO UPDATE SET image_data = excluded.image_data
        """, (client_id, process(data, logo=True)))
    else:
        conn.execute("DELETE FROM client_logos WHERE client_id = ?", (client_id,))


def file_for(kind: str, record_id: str, can_see_client) -> bytes | None:
    """The picture's bytes when ``can_see_client(company id)`` allows it; staff pictures are always visible."""
    with get_connection(snapshot=True) as conn:
        if kind == "users":
            owner = user_owner(conn, record_id)
            if owner is None or (owner[0] == USER and not can_see_client(owner[1])):
                return None
        elif not can_see_client(record_id):
            return None
        return read(conn, kind, record_id)
