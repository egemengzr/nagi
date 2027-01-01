"""Exercise the remote program in a temporary filesystem without SSH or sudo."""
from pathlib import Path
import runpy
import tempfile
import unittest

script = Path(__file__).resolve().parents[1] / "tools/joycon-home.py"
namespace = {"__name__": "fixture"}
exec(runpy.run_path(str(script))["REMOTE"], namespace)
configure = namespace["configure"]


class HomeRule(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.vendor = self.root / "usr/share/X11/xorg.conf.d/50-joystick.conf"
        self.vendor.parent.mkdir(parents=True)
        self.vendor.write_text('Section "InputClass"\n'
                               ' MatchProduct "Nintendo Switch Combined Joy-Cons|Other"\n'
                               ' Option "MapButton12" "key=133" #Super_L\nEndSection\n')
        self.path = self.root / "etc/X11/xorg.conf.d/99-nagi-joycon-home.conf"

    def test_round_trip(self):
        original = self.vendor.read_bytes()
        for _ in range(2):
            configure("install", self.root)
        self.assertIn('Option "MapButton12" "none"', self.path.read_text())
        self.assertEqual(self.path.read_text().count("Option "), 1)
        for _ in range(2):
            configure("restore", self.root)
        self.assertFalse(self.path.exists())
        self.assertEqual(self.vendor.read_bytes(), original)

    def test_unknown_mapping(self):
        self.vendor.write_text(self.vendor.read_text().replace("133", "134"))
        with self.assertRaises(SystemExit):
            configure("install", self.root)
        self.assertFalse(self.path.exists())

    def test_existing_file_or_link(self):
        self.path.parent.mkdir(parents=True)
        self.path.write_text("local settings")
        for action in ("install", "restore"):
            with self.assertRaises(SystemExit):
                configure(action, self.root)
        self.path.unlink()
        self.path.symlink_to(self.vendor)
        with self.assertRaises(SystemExit):
            configure("install", self.root)


if __name__ == "__main__":
    unittest.main()
