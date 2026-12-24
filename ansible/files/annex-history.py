#!/usr/bin/env python3
"""Publish a complete snapshot of top-level Annex notes to a private bare repo."""
from datetime import datetime, timezone
import fcntl
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile


def identity(info):
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def inventory(directory):
    files = {}
    for name in os.listdir(directory):
        if not name.endswith(".md") or name.startswith((".", "_")) or ".syncthing" in name:
            continue
        info = os.stat(name, dir_fd=directory, follow_symlinks=False)
        if stat.S_ISREG(info.st_mode):
            files[name] = identity(info)
    return files


def snapshot(notes, repo, directory):
    files = inventory(directory)
    if not files:
        sys.exit("Empty note collection. Check the source before recording deletions.")

    def git(*args, **kwargs):
        return subprocess.check_output(
            ["git", "--git-dir", repo, *args], stderr=subprocess.PIPE, **kwargs
        ).decode("utf-8", errors="surrogateescape").rstrip("\n")

    if not (repo / "HEAD").exists():
        git("init", "--bare", "--initial-branch=main", "--quiet")
    ref = "refs/heads/main"
    if git("symbolic-ref", "HEAD") != ref:
        sys.exit("Unexpected history branch.")
    parent = git("for-each-ref", "--format=%(objectname)", ref)
    if not parent:
        # Retry configuration if the first run stopped after git init.
        git("config", "user.name", "Annex History")
        git("config", "user.email", "history@annex.invalid")
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp) / "notes"
        work.mkdir()
        for name, expected in files.items():
            fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
            with os.fdopen(fd, "rb") as source:
                if identity(os.fstat(fd)) != expected:
                    sys.exit("Note replaced during snapshot. Retry next run.")
                with (work / name).open("xb") as target:
                    shutil.copyfileobj(source, target)

        # A fresh index captures deletions and cannot retain an interrupted run.
        env = dict(os.environ, GIT_INDEX_FILE=str(Path(temp) / "index"))
        git("--work-tree", work, "add", "-f", "-A", "--", ".", cwd=work, env=env)
        tree = git("write-tree", env=env)
        if inventory(directory) != files or not os.path.samestat(os.fstat(directory), notes.lstat()):
            sys.exit("Collection changed during snapshot. Retry next run.")

    if parent and git("rev-parse", parent + "^{tree}") == tree:
        print(f"{len(files)} notes, 0 changes")
        return
    changed = len(files)
    if parent:
        changed = git("diff", "--no-renames", "--name-only", "-z", parent, tree).count("\0")
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    parents = ["-p", parent] if parent else []
    commit = git("commit-tree", tree, *parents, "-m", f"Notes snapshot {timestamp}")
    git("update-ref", ref, commit, parent)
    print(f"{len(files)} notes, {changed} changed paths")


def main(notes, repo):
    os.umask(0o077)
    if repo.is_symlink() or repo.resolve().is_relative_to(notes.resolve()):
        sys.exit("Invalid history destination.")
    repo.mkdir(mode=0o700, exist_ok=True)
    with (repo / "snapshot.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        directory = os.open(notes, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            snapshot(notes, repo.resolve(), directory)
        finally:
            os.close(directory)


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]), Path(sys.argv[2]))
    except subprocess.CalledProcessError as error:
        sys.exit(f"Git {error.cmd[3]} failed (exit {error.returncode}).")
    except OSError as error:
        sys.exit(f"Snapshot failed: {error.strerror}")
