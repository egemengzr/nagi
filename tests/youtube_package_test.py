"""Check the artifact intended for Mozilla, independent of a developer profile."""
import io
import json
from pathlib import Path
import runpy
import unittest
from zipfile import ZipFile

build = runpy.run_path(str(Path(__file__).resolve().parents[1] /
                           "browser/package_youtube.py"))["package"]


class Release(unittest.TestCase):
    def test_contents_and_identity(self):
        stream = io.BytesIO()
        build(stream)
        with ZipFile(stream) as archive:
            self.assertEqual(set(archive.namelist()), {
                "manifest.json", "navigation.js", "player.js", "display.js",
                "content.js", "player.css", "release.js"})
            manifest = json.loads(archive.read("manifest.json"))
            self.assertEqual(manifest["browser_specific_settings"]["gecko"]["id"],
                             "youtube@nagi.local")
            self.assertEqual(manifest["permissions"], ["storage", "nativeMessaging"])
            self.assertEqual(manifest["background"]["scripts"], ["release.js"])
            self.assertNotIn(b"tabs.create", archive.read("release.js"))

    def test_rebuild(self):
        first, second = io.BytesIO(), io.BytesIO()
        build(first)
        build(second)
        self.assertEqual(first.getvalue(), second.getvalue())


if __name__ == "__main__":
    unittest.main()
