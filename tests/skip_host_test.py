"""Exercise window guards without sending a key to the developer's desktop."""
from pathlib import Path
import runpy
import unittest
from unittest.mock import Mock

send_return = runpy.run_path(str(Path(__file__).resolve().parents[1] /
                                  "browser/skip_host.py"))["send_return"]


class WindowGuard(unittest.TestCase):
    def test_rejects_foreign_pid_and_focus_change(self):
        for responses in ([b"20", b"123"], [b"20", b"456", b"21"]):
            run = Mock(side_effect=responses)
            self.assertNotEqual(send_return(b"456", run), "sent")
            self.assertFalse(any("key" in call.args[0] for call in run.call_args_list))

    def test_single_return(self):
        run = Mock(side_effect=[b"20", b"456", b"20", b""])
        self.assertEqual(send_return(b"456", run), "sent")
        run.assert_called_with(["/usr/bin/xdotool", "key", "Return"], timeout=1)


if __name__ == "__main__":
    unittest.main()
