"""Serve CRM routes using Flask or Python's standard library."""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from crm.database import init_db

from .routes import dispatch, response

MAX_REQUEST = 14 * 1024 * 1024

init_db()


try:
    from flask import Flask, jsonify, request
except ModuleNotFoundError:
    Flask = None

app = None
if Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_REQUEST

    @app.errorhandler(413)
    def request_too_large(_):
        return jsonify(error="The attachment exceeds the upload limit."), 413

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
        return jsonify(data), status, headers


class _CrmHandler(BaseHTTPRequestHandler):
    def _handle(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length > MAX_REQUEST:
            status, data, headers = response(413, {"error": "The attachment exceeds the upload limit."})
        else:
            status, data, headers = dispatch(
                self.command, self.path, self.headers.get("Content-Type", ""),
                self.rfile.read(length), self.headers.get("Cookie", ""), False,
            )
        raw = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(raw)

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
