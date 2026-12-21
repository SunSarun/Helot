"""Owner-only secret files for credentials an administrator saves from Settings."""

import os
from pathlib import Path
from tempfile import NamedTemporaryFile


from .environment import getenv

def secret_path(environment_variable, file_name):
    """The file named by the environment variable, else the user's state directory."""
    if configured := getenv(environment_variable):
        return Path(configured).expanduser()
    state_home = Path(os.getenv("XDG_STATE_HOME") or Path.home() / ".local" / "state")
    return state_home / "helot-crm" / file_name


def read_secret(path, limit=512):
    try:
        with path.open(encoding="utf-8") as file:
            return file.read(limit + 1).strip()
    except FileNotFoundError:
        # Direct-run installations may still have a credential in the old state folder.
        # Docker credentials use the unchanged /app/secrets volume instead.
        if path.parent.name == "helot-crm":
            legacy = path.parent.with_name("shalom-crm") / path.name
            try:
                with legacy.open(encoding="utf-8") as file:
                    return file.read(limit + 1).strip()
            except FileNotFoundError:
                pass
        return ""


def store_secret(path, value):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    temporary = None
    try:
        # NamedTemporaryFile gives the temporary file owner-only permissions.
        # Atomically replace the secret so concurrent readers never see a partial write.
        with NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as file:
            temporary = Path(file.name)
            file.write(value)
            file.flush()
            os.fsync(file.fileno())
        temporary.replace(path)
        if path.parent.name == "helot-crm":
            (path.parent.with_name("shalom-crm") / path.name).unlink(missing_ok=True)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def remove_secret(path):
    path.unlink(missing_ok=True)
    if path.parent.name == "helot-crm":
        (path.parent.with_name("shalom-crm") / path.name).unlink(missing_ok=True)
