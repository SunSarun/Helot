"""Uploaded files on disk.

Files live under ``HELOT_FILE_DIR`` (default ``~/helot-data``; the API container mounts
the host's ``~/helot-data`` at ``/app/data``). The database keeps only the storage key,
name and size. Files saved before disk storage existed stay in their BYTEA columns and
are still served from there. Nothing here deletes a completed file; only the partial
file of an interrupted upload is removed.

Large files arrive in two steps: ``POST /api/uploads`` streams the raw bytes to disk and
returns an upload ID, then the document or message request names that ID. An upload can
be attached once, and only by the account that sent it.
"""

import hashlib
import os
import re
import shutil
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from .environment import getenv

MAX_UPLOAD_BYTES = 1024 ** 3  # 1 GiB
CHUNK = 1024 * 1024
# Keep this much disk free after any upload, so the database and logs never run out of space.
RESERVE_BYTES = 2 * 1024 ** 3
# Uploads waiting to be attached, per account per day; this stops one account filling the disk.
MAX_PENDING_UPLOADS = 50
KEY = re.compile(r"\d{4}/\d{2}/[0-9a-f]{32}")


def root() -> Path:
    return Path(getenv("HELOT_FILE_DIR") or Path.home() / "helot-data")


def path_for(key: str) -> Path:
    if not KEY.fullmatch(key or ""):
        raise ValueError("The stored file could not be found.")
    return root() / key


def clean_name(value) -> str:
    name = str(value or "").replace("\\", "/").rsplit("/", 1)[-1].strip()
    if not name or len(name) > 255 or any(ord(char) < 32 or char == "\x7f" for char in name):
        raise ValueError("Choose a file with a valid filename.")
    return name


def size_label(length: int) -> str:
    if length >= 1024 ** 3:
        return f"{length / 1024 ** 3:.2f} GB"
    return f"{length / 1024 ** 2:.1f} MB" if length >= 1024 ** 2 else f"{max(1, round(length / 1024))} KB"


def _new_key() -> tuple[str, Path]:
    now = datetime.now(timezone.utc)
    key = f"{now:%Y/%m}/{uuid4().hex}"
    target = root() / key
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    return key, target


def _check_space(length: int) -> None:
    directory = root()
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    if shutil.disk_usage(directory).free < length + RESERVE_BYTES:
        raise ValueError("The server is low on storage. Ask an administrator to free space, then try again.")


def write_stream(stream, length: int) -> tuple[str, int, str]:
    """Copy exactly ``length`` bytes to a new file. Returns (key, size, sha256)."""
    if not 0 < length <= MAX_UPLOAD_BYTES:
        raise ValueError("Files must be between 1 byte and 1 GB.")
    _check_space(length)
    key, target = _new_key()
    partial = target.with_name(target.name + ".part")
    digest = hashlib.sha256()
    received = 0
    try:
        with open(partial, "xb") as output:
            while received < length:
                chunk = stream.read(min(CHUNK, length - received))
                if not chunk:
                    break
                output.write(chunk)
                digest.update(chunk)
                received += len(chunk)
            output.flush()
            os.fsync(output.fileno())
        if received != length:
            raise ValueError("The upload was interrupted. Try again.")
        partial.rename(target)
    except BaseException:
        # An unfinished upload is not data anyone sent in full, so its partial file is removed.
        partial.unlink(missing_ok=True)
        raise
    return key, received, digest.hexdigest()


def write_bytes(content: bytes) -> tuple[str, int]:
    from io import BytesIO
    key, size, _ = write_stream(BytesIO(content), len(content))
    return key, size


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def receive(connect, stream, length: int, file_name, user_id: str) -> dict:
    """Store a streamed upload for ``user_id`` and return its ID, name and size.

    The file is written outside any transaction, so a slow upload never holds a database connection.
    """
    name = clean_name(file_name)
    since = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(timespec="milliseconds")
    with connect() as conn:
        pending = conn.execute(
            "SELECT COUNT(*) AS total FROM file_uploads WHERE uploaded_by = ? AND attached_at IS NULL AND created_at > ?",
            (user_id, since),
        ).fetchone()["total"]
    if pending >= MAX_PENDING_UPLOADS:
        raise ValueError("You have many uploads that were never sent. Send them before uploading more.")
    key, size, digest = write_stream(stream, length)
    upload_id = f"UPL-{uuid4().hex}"
    with connect() as conn:
        conn.execute("""
            INSERT INTO file_uploads (id, storage_key, file_name, byte_size, sha256, uploaded_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (upload_id, key, name, size, digest, user_id, _now()))
    return {"uploadId": upload_id, "fileName": name, "fileSize": size_label(size), "bytes": size}


@dataclass(frozen=True)
class Attachment:
    """A file named by a request: an earlier upload, or small base64 ``fileData``."""
    upload_id: str = ""
    uploader: str = ""
    name: str = ""
    content: bytes | None = None


@dataclass(frozen=True)
class Stored:
    name: str
    key: str
    size: int


def claim(conn, attachment: Attachment) -> Stored:
    """Turn a request's attachment into a stored file, inside the caller's transaction."""
    if attachment.upload_id:
        row = conn.execute("""
            SELECT storage_key, file_name, byte_size, uploaded_by, attached_at FROM file_uploads
            WHERE id = ? FOR UPDATE
        """, (attachment.upload_id,)).fetchone()
        if not row or not attachment.uploader or row["uploaded_by"] != attachment.uploader:
            raise ValueError("The uploaded file was not found. Upload it again.")
        if row["attached_at"]:
            raise ValueError("This upload was already sent. Upload the file again.")
        conn.execute("UPDATE file_uploads SET attached_at = ? WHERE id = ?", (_now(), attachment.upload_id))
        return Stored(row["file_name"], row["storage_key"], row["byte_size"])
    key, size = write_bytes(attachment.content)
    return Stored(attachment.name, key, size)


@dataclass(frozen=True)
class FileBody:
    """A file response. ``key`` points at a file on disk; ``content`` is a legacy database copy
    or a document made for the request (invoice and receipt PDFs)."""
    name: str
    key: str = ""
    content: bytes | None = None
    content_type: str = "application/octet-stream"

    def open(self):
        if self.key:
            return open(path_for(self.key), "rb")
        from io import BytesIO
        return BytesIO(self.content or b"")

    def size(self) -> int:
        return path_for(self.key).stat().st_size if self.key else len(self.content or b"")


def body(name: str, key: str, content) -> FileBody | None:
    if key:
        return FileBody(name, key=key) if path_for(key).is_file() else None
    return FileBody(name, content=bytes(content)) if content is not None else None
