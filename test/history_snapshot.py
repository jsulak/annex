"""Run with python3 test/history_snapshot.py against disposable files."""
import fcntl
import os
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / "ansible/files/annex-history.py"


class HistoryTest(unittest.TestCase):
    def test_snapshot_and_recovery(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            notes = root / "notes"
            notes.mkdir()
            repo = root / "history.git"
            clone = root / "clone"

            def snapshot(success=True):
                result = subprocess.run(["python3", SCRIPT, notes, repo], capture_output=True)
                self.assertEqual(result.returncode == 0, success, result.stderr)

            def git(*args):
                return subprocess.check_output(["git", "-C", repo, *args]).strip()

            note = notes / "- Café [draft].md"
            note.write_bytes(b"original\r\n")
            conflict = notes / "a.sync-conflict-123.md"
            conflict.write_text("keep")
            for name in ["_private.md", ".hidden.md", "x.syncthing.md", "file.jpg", "_annex.json"]:
                (notes / name).write_text("private")
            (notes / "link.md").symlink_to(notes / "_private.md")
            (notes / "folder.md").mkdir()
            snapshot()
            snapshot()
            snapshot()
            self.assertEqual(git("rev-list", "--count", "main"), b"1")
            subprocess.run(["git", "clone", "-q", repo, clone], check=True)
            self.assertEqual({f.name for f in clone.iterdir()}, {".git", note.name, conflict.name})
            self.assertEqual((clone / note.name).read_bytes(), b"original\r\n")

            note.write_text("edited")
            with (repo / "snapshot.lock").open("a") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                snapshot(False)
            self.assertEqual(git("rev-list", "--count", "main"), b"1")
            # Interrupt after staging and before publishing the tree.
            run_snapshot = runpy.run_path(str(SCRIPT))["snapshot"]
            directory = os.open(notes, os.O_RDONLY | os.O_DIRECTORY)
            original = subprocess.check_output

            def interrupt(command, **kwargs):
                if "write-tree" in command:
                    raise InterruptedError
                return original(command, **kwargs)

            try:
                with patch("subprocess.check_output", side_effect=interrupt):
                    with self.assertRaises(InterruptedError):
                        run_snapshot(notes, repo, directory)
            finally:
                os.close(directory)
            self.assertEqual(git("rev-list", "--count", "main"), b"1")
            snapshot()
            note.rename(notes / "new.md")
            conflict.unlink()
            snapshot()
            self.assertEqual(git("ls-tree", "--name-only", "main"), b"new.md")
            (notes / "new.md").unlink()
            snapshot(False)
            notes.rename(root / "offline")
            snapshot(False)
            (root / "offline").rename(notes)
            self.assertEqual(git("rev-list", "--count", "main"), b"3")
            (notes / "new.md").write_bytes((clone / note.name).read_bytes())
            snapshot()
            self.assertEqual(git("rev-list", "--count", "main"), b"4")
            self.assertEqual(git("show", "main:new.md"), b"original")
            self.assertEqual(git("show", "main~1:new.md"), b"edited")


if __name__ == "__main__":
    unittest.main()
