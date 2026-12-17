"""Compatibility entry point. The HTTP API lives in the api package."""

from api.server import app, run

__all__ = ["app", "run"]


if __name__ == "__main__":
    run()
