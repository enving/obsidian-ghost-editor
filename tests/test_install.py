import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("install", ROOT / "install.py")
install = importlib.util.module_from_spec(spec)
spec.loader.exec_module(install)
PLUGIN_ID = json.loads((ROOT / "manifest.json").read_text())["id"]


class InstallTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.vault = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_copies_bundled_files_and_enables_plugin(self):
        destination = install.install(self.vault, "https://example.org/", enable=True)
        self.assertEqual(destination.name, PLUGIN_ID)
        for name in ("main.js", "manifest.json", "styles.css"):
            self.assertTrue((destination / name).exists())
        data = json.loads((destination / "data.json").read_text())
        self.assertEqual(data["url"], "https://example.org")
        self.assertNotIn("apiKey", data)
        enabled = json.loads((self.vault / ".obsidian/community-plugins.json").read_text())
        self.assertEqual(enabled, [PLUGIN_ID])

    def test_changed_installed_file_is_backed_up_before_replacement(self):
        destination = install.install(self.vault)
        (destination / "styles.css").write_text("/* geändert */")
        install.install(self.vault)
        backups = list((self.vault / ".redaktion/plugin-backups").iterdir())
        self.assertEqual(len(backups), 1)
        self.assertEqual((backups[0] / "styles.css").read_text(), "/* geändert */")
        self.assertEqual(
            (destination / "styles.css").read_bytes(), (ROOT / "styles.css").read_bytes()
        )

    def test_enabling_twice_does_not_duplicate_entry(self):
        install.install(self.vault, enable=True)
        install.install(self.vault, enable=True)
        enabled = json.loads((self.vault / ".obsidian/community-plugins.json").read_text())
        self.assertEqual(enabled, [PLUGIN_ID])

    def test_plaintext_credentials_are_not_overwritten(self):
        destination = install.install(self.vault)
        (destination / "data.json").write_text('{"apiKey": "id:secret"}')
        with self.assertRaises(ValueError):
            install.install(self.vault, "https://example.org")
        self.assertEqual(json.loads((destination / "data.json").read_text())["apiKey"], "id:secret")


if __name__ == "__main__":
    unittest.main()
