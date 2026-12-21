"""Serve CRM routes using Flask or Python's standard library."""

import json
import os
import shutil
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import quote

from crm import files
from crm.database import init_db

from .routes import dispatch, response, upload

# JSON requests stay small. Files up to 1 GiB go to POST /api/uploads, which streams them to disk.
MAX_REQUEST = 14 * 1024 * 1024
UPLOAD_PATH = "/api/uploads"

# Stored files are always downloads: never rendered or sniffed by the browser from the API origin.
FILE_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
}

init_db()


def _disposition(name: str) -> str:
    fallback = "".join(char if 32 <= ord(char) < 127 and char not in '"\\' else "_" for char in name) or "download"
    return f"attachment; filename=\"{fallback}\"; filename*=UTF-8''{quote(name, safe='')}"


try:
    from flask import Flask, Response, jsonify, request, send_file
except ModuleNotFoundError:
    Flask = None

app = None
if Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_REQUEST

    @app.errorhandler(413)
    def request_too_large(_):
        return jsonify(error="The request is too large. Files can be up to 1 GB."), 413

    def _file_response(file, headers):
        if file.key:
            sent = send_file(files.path_for(file.key), mimetype=file.content_type, as_attachment=True,
                             download_name=file.name, conditional=True, etag=False, max_age=0)
        else:
            sent = Response(file.content or b"", mimetype=file.content_type)
            sent.headers["Content-Disposition"] = _disposition(file.name)
        sent.headers.update({**FILE_HEADERS, **headers})
        return sent

    @app.route(UPLOAD_PATH, methods=["POST"])
    def uploads():
        length = request.content_length or 0
        if length > files.MAX_UPLOAD_BYTES:
            return jsonify(error="Files must be between 1 byte and 1 GB."), 413
        request.max_content_length = files.MAX_UPLOAD_BYTES
        status, data, headers = upload(
            request.stream, length, request.content_type or "",
            request.headers.get("X-File-Name", ""), request.headers.get("Cookie", ""),
        )
        return jsonify(data), status, headers

    @app.route("/", defaults={"path": ""})
    @app.route("/api/<path:path>", methods=["GET", "POST", "PATCH", "PUT"])
    def api(path):
        url = f"/api/{path}" if path else "/"
        if request.query_string:
            url += "?" + request.query_string.decode("latin-1")
        status, data, headers = dispatch(
            request.method, url, request.content_type or "",
            request.get_data(), request.headers.get("Cookie", ""), request.is_secure,
        )
        if isinstance(data, files.FileBody):
            return _file_response(data, headers)
        return jsonify(data), status, headers


class _CrmHandler(BaseHTTPRequestHandler):
    def _send_json(self, status, data, headers):
        raw = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(raw)

    def _send_file(self, file, headers):
        with file.open() as source:
            self.send_response(200)
            self.send_header("Content-Type", file.content_type)
            self.send_header("Content-Length", str(file.size()))
            self.send_header("Content-Disposition", _disposition(file.name))
            for name, value in {**FILE_HEADERS, **headers}.items():
                self.send_header(name, value)
            self.end_headers()
            shutil.copyfileobj(source, self.wfile, files.CHUNK)

    def _handle(self):
        length = int(self.headers.get("Content-Length", "0"))
        if self.command == "POST" and self.path.split("?", 1)[0] == UPLOAD_PATH:
            self._send_json(*upload(
                self.rfile, length, self.headers.get("Content-Type", ""),
                self.headers.get("X-File-Name", ""), self.headers.get("Cookie", ""),
            ))
            return
        if length > MAX_REQUEST:
            status, data, headers = response(413, {"error": "The request is too large. Files can be up to 1 GB."})
        else:
            status, data, headers = dispatch(
                self.command, self.path, self.headers.get("Content-Type", ""),
                self.rfile.read(length), self.headers.get("Cookie", ""), False,
            )
        if isinstance(data, files.FileBody):
            self._send_file(data, headers)
        else:
            self._send_json(status, data, headers)

    do_GET = _handle
    do_POST = _handle
    do_PATCH = _handle
    do_PUT = _handle


def run() -> None:
    port = int(os.getenv("PORT", "5000"))
    host = os.getenv("HOST", "127.0.0.1")
    if Flask:
        app.run(host=host, port=port)
    else:
        ThreadingHTTPServer((host, port), _CrmHandler).serve_forever()
