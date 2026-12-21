"""Compatibility coverage for Helot's internal project-name migration."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from crm.config import load_database_config
from crm.environment import getenv
from crm.secret_files import read_secret, remove_secret, secret_path, store_secret


class ProjectNamesTest(unittest.TestCase):
    def test_helot_environment_values_take_priority_including_empty_values(self):
        with patch.dict(os.environ, {"SHALOM_REDIS_URL": "redis://previous"}, clear=True):
            self.assertEqual(getenv("HELOT_REDIS_URL"), "redis://previous")
            os.environ["HELOT_REDIS_URL"] = "redis://current"
            self.assertEqual(getenv("HELOT_REDIS_URL"), "redis://current")
            self.assertEqual(getenv("SHALOM_REDIS_URL"), "redis://current")
            os.environ["HELOT_REDIS_URL"] = ""
            self.assertEqual(getenv("HELOT_REDIS_URL", "fallback"), "")
            self.assertEqual(getenv("HELOT_MISSING", "fallback"), "fallback")

    def test_previous_database_environment_and_config_remain_readable(self):
        with TemporaryDirectory() as directory:
            config = Path(directory) / "config.toml"
            config.write_text('[database.production]\ndsn_env = "HELOT_DATABASE_URL"\n')
            with patch.dict(os.environ, {"SHALOM_DB_CONFIG": str(config), "SHALOM_DATABASE_URL": "dbname=previous"}, clear=True):
                self.assertEqual(load_database_config().postgres_dsn, "dbname=previous")
                os.environ["HELOT_DATABASE_URL"] = "dbname=current"
                self.assertEqual(load_database_config().postgres_dsn, "dbname=current")
                # An existing custom TOML can still name the former environment variable.
                config.write_text('[database.production]\ndsn_env = "SHALOM_DATABASE_URL"\n')
                self.assertEqual(load_database_config().postgres_dsn, "dbname=current")

    def test_secret_files_survive_the_default_state_directory_rename(self):
        with TemporaryDirectory() as directory, patch.dict(os.environ, {"XDG_STATE_HOME": directory}, clear=True):
            path = secret_path("HELOT_TELEGRAM_TOKEN_FILE", "telegram-token")
            self.assertEqual(path, Path(directory) / "helot-crm" / "telegram-token")
            previous = Path(directory) / "shalom-crm" / "telegram-token"
            previous.parent.mkdir()
            previous.write_text("previous-test-token")
            self.assertEqual(read_secret(path), "previous-test-token")
            store_secret(path, "current-test-token")
            self.assertEqual(read_secret(path), "current-test-token")
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            self.assertFalse(previous.exists())
            previous.write_text("do-not-restore-this-token")
            remove_secret(path)
            self.assertEqual(read_secret(path), "")
            self.assertFalse(previous.exists())
