#!/usr/bin/env python3
"""Install the bundled plugin into a vault; no credentials are copied or stored."""
import argparse
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PLUGIN_ID = json.loads((ROOT / "manifest.json").read_text())["id"]
FILES = (
    ("dist/main.js", "main.js"),
    ("manifest.json", "manifest.json"),
    ("styles.css", "styles.css"),
)


def install(vault, url=None, enable=False):
    vault = Path(vault)
    destination = vault / ".obsidian" / "plugins" / PLUGIN_ID
    destination.mkdir(parents=True, exist_ok=True)
    backup = None
    for src, name in FILES:
        target = destination / name
        new = (ROOT / src).read_bytes()
        if target.exists() and target.read_bytes() != new:
            backup = backup or vault / ".redaktion" / "plugin-backups" / datetime.now(
                timezone.utc
            ).strftime("%Y%m%dT%H%M%SZ")
            backup.mkdir(parents=True, exist_ok=True)
            shutil.copy2(target, backup / name)
        shutil.copy2(ROOT / src, target)
    if url:
        settings = destination / "data.json"
        data = json.loads(settings.read_text()) if settings.exists() else {}
        if data.get("apiKey"):
            raise ValueError("Existing plaintext credentials need deliberate migration")
        data.update(url=url.rstrip("/"), secretName=data.get("secretName", "aos-ghost-admin"))
        settings.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    if enable:
        path = vault / ".obsidian" / "community-plugins.json"
        plugins = json.loads(path.read_text()) if path.exists() else []
        if PLUGIN_ID not in plugins:
            plugins.append(PLUGIN_ID)
            path.write_text(json.dumps(plugins, ensure_ascii=False, indent=2) + "\n")
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--vault", type=Path, required=True)
    parser.add_argument("--url")
    parser.add_argument("--enable", action="store_true")
    args = parser.parse_args()
    print(install(args.vault, args.url, args.enable))
