"""Reference-version guards must fail before a misleading differential result."""
import contextlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import escaped_oracle


class GitReferenceTests(unittest.TestCase):
    def test_supported_stable_git_versions_and_windows_builds(self):
        for measured, expected in [
            ("git version 2.43.0", "2.43.0"),
            ("git version 2.43.7", "2.43.0"),
            ("git version 2.43.0.windows.1", "2.43.0"),
            ("git version 2.56.0", "2.56.0"),
            ("git version 2.56.1", "2.56.0"),
            ("git version 2.56.1.windows.1", "2.56.0"),
            ("git version 2.56.0.windows.4", "2.56.0"),
        ]:
            with self.subTest(measured=measured):
                self.assertEqual(escaped_oracle.resolve_reference_version(measured), expected)

    def test_other_git_families_are_not_mapped_to_the_latest_target(self):
        for measured in [
            "git version 2.39.5", "git version 2.42.0", "git version 2.44.0",
            "git version 2.55.0", "git version 2.57.0", "git version 3.0.0",
        ]:
            with self.subTest(measured=measured):
                with self.assertRaisesRegex(ValueError, r"requires stable Git 2\.43\.x or 2\.56\.x"):
                    escaped_oracle.resolve_reference_version(measured)

    def test_malformed_prerelease_or_non_git_output_is_rejected(self):
        for measured in [
            None, "", "2.56.0", "moonc v2.56.0", "git version 2.56",
            "git version 2.56.01", "git version 02.56.0", "git version 2.56.0-rc1",
            "git version 2.56.0.rc1", "git version 2.56.0.windows.",
            "git version 2.56.0.windows.01", "git version 2.56.0.windows.1.extra",
            "git version 2.56.0garbage", "git version 2.56.0\ngit version 2.43.0",
            "git version 2.56.0 (unknown vendor build)",
        ]:
            with self.subTest(measured=measured):
                with self.assertRaises(ValueError):
                    escaped_oracle.resolve_reference_version(measured)

    def test_unsupported_git_replaces_stale_success_before_index_or_node_use(self):
        with tempfile.TemporaryDirectory(prefix="moonpathspec-reference-test-") as directory:
            report_path = Path(directory) / "reference.json"
            report_path.write_text(json.dumps({
                "passed": True, "status": "passed", "run_id": "old-success",
                "reference_version": "2.56.0", "cases": [{"passed": True}],
            }), encoding="utf-8")
            git_version = subprocess.CompletedProcess(
                ["mock-git", "--version"], 0, stdout=b"git version 2.39.5\n", stderr=b""
            )
            arguments = [
                "escaped_oracle.py", "--git", "mock-git", "--node", "mock-node",
                "--output", str(report_path), "--generated", "0",
            ]
            with patch.object(sys, "argv", arguments), \
                    patch.object(escaped_oracle.subprocess, "run", return_value=git_version) as run, \
                    patch.object(escaped_oracle, "VirtualIndex") as index, \
                    contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(escaped_oracle.main(), 1)
            run.assert_called_once()
            index.assert_not_called()
            report = json.loads(report_path.read_text(encoding="utf-8"))
            self.assertFalse(report["passed"])
            self.assertEqual(report["status"], "failed")
            self.assertNotEqual(report["run_id"], "old-success")
            self.assertEqual(report["git_version"], "git version 2.39.5")
            self.assertNotIn("reference_version", report)
            self.assertEqual(report["cases"], [])
            self.assertIn("requires stable Git 2.43.x or 2.56.x", report["runner_error"])


if __name__ == "__main__":
    unittest.main()
