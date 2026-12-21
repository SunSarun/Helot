"""Helot configuration with compatibility for installations using the former prefix."""

import os


def getenv(name, default=None):
    """Prefer HELOT_ values, including explicit empty values, then the former name."""
    if name.startswith("SHALOM_"):
        name = "HELOT_" + name.removeprefix("SHALOM_")
    if name in os.environ:
        return os.environ[name]
    if name.startswith("HELOT_"):
        return os.environ.get("SHALOM_" + name.removeprefix("HELOT_"), default)
    return default
