#!/usr/bin/env python3
"""Normalize the group and mode of regular, single-link Annex Markdown notes."""

import argparse
import grp
import json
import os
from pathlib import Path
import pwd
import stat
import sys


def eligible(name):
    try:
        length = len(name.encode("utf-8"))
    except UnicodeEncodeError:
        return False
    return (name.endswith(".md") and not name.startswith((".", "_"))
            and ".syncthing" not in name and "\\" not in name and length <= 255)


def normalize(notes, owner, read_group, check):
    uid = pwd.getpwnam(owner).pw_uid
    gid = grp.getgrnam(read_group).gr_gid
    directory = os.open(notes, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    count = changed = 0
    try:
        root = os.fstat(directory)
        if (root.st_uid, root.st_gid, stat.S_IMODE(root.st_mode)) != (uid, gid, 0o2750):
            raise ValueError("Notes directory must have the configured owner, read group and mode 2750")
        for name in os.listdir(directory):
            if not eligible(name):
                continue
            expected = os.stat(name, dir_fd=directory, follow_symlinks=False)
            if not stat.S_ISREG(expected.st_mode) or expected.st_nlink != 1:
                continue
            fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
            try:
                info = os.fstat(fd)
                if not os.path.samestat(info, expected) or info.st_nlink != 1:
                    raise ValueError("A note changed during permission normalization; rerun the task")
                if info.st_uid != uid or "system.posix_acl_access" in os.listxattr(fd):
                    raise ValueError("A note has an unexpected owner or access ACL; review before normalizing")
                count += 1
                if info.st_gid == gid and stat.S_IMODE(info.st_mode) == 0o640:
                    continue
                if not check:
                    os.fchown(fd, -1, gid)
                    os.fchmod(fd, 0o640)
                changed += 1
            finally:
                os.close(fd)
        if not os.path.samestat(root, notes.lstat()):
            raise ValueError("Notes directory changed during normalization; rerun the task")
    finally:
        os.close(directory)
    print(json.dumps({"notes": count, "changed": changed}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("notes", type=Path)
    parser.add_argument("owner")
    parser.add_argument("read_group")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        normalize(args.notes, args.owner, args.read_group, args.check)
    except (OSError, ValueError, KeyError) as error:
        sys.exit(f"Note permission normalization failed: {error.strerror if isinstance(error, OSError) else error}")
