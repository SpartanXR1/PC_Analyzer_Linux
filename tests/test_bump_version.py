import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bump_version import bump


class TestBumpVersion(unittest.TestCase):
    def test_patch_increments_normally(self):
        self.assertEqual(bump("0.0.9-pre-rc"), "0.0.10-pre-rc")

    def test_patch_rolls_to_minor_at_10(self):
        self.assertEqual(bump("0.0.10-pre-rc"), "0.1.0-pre-rc")

    def test_minor_rolls_to_major_at_10(self):
        self.assertEqual(bump("0.10.10-pre-rc"), "1.0.0-pre-rc")

    def test_minor_patch_10_rolls_minor(self):
        self.assertEqual(bump("0.1.10-pre-rc"), "0.2.0-pre-rc")

    def test_release_format_without_suffix(self):
        self.assertEqual(bump("0.10.10"), "1.0.0")

    def test_rejects_over_limit_component(self):
        with self.assertRaises(ValueError):
            bump("0.0.11-pre-rc")


if __name__ == "__main__":
    unittest.main()
