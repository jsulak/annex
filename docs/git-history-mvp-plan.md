# Automatic Git history for Annex notes

**MVP · December 24, 2026 · Implemented**

Keep writing in Annex or any editor that works with the synced Markdown folder. Every five minutes, the VPS records one Git commit if the notes have changed. To explore older versions, clone the private history repository to the Mac and open it in Magit. Daily editing requires no Git commands.

The history starts with the first successful snapshot. It captures what reached the VPS at each run. An edit made and undone between runs can disappear, and several offline edits may arrive as one version. Commit times describe when the VPS captured a change.

## Where everything lives

| Location | Purpose |
| --- | --- |
| VPS `/home/annex/notes/` | Live files shared by Annex and Syncthing. The snapshot job reads them. |
| VPS `/home/annex/.annex/history.git/` | Private bare Git repository with one branch, `main`. Only the snapshot job writes history. |
| Mac `~/src/annex-history/` | Optional ordinary clone for browsing, comparing, and recovering text. Keep it outside the synced folder. |

Use the original filenames and Markdown contents. Keep all commits in order. The notes repository has no connection to the public Annex source repository. Existing backups continue independently because the live notes and history share a disk.

## How it works

Use Ansible to install Git, a small snapshot script, and a systemd oneshot service with a five-minute timer. Run as the existing app user with a private file creation mask of `0077`. Use the configured `notes_dir` and `app_user`. Keep the script and units independent of the Annex application release so a deployment can run without resetting history.

1. **Initialize once.** Create the private repository with `HEAD` pointing to `main`. Set a repository-local author such as `Annex History`. Take a baseline after confirming that the expected notes folder is present and synced. Reprovisioning must reuse the existing history.
2. **Select notes.** Follow [Annex’s file selection rules](../server/lib/fileStore.ts#L144). Include only regular, top-level `.md` files, including Syncthing conflict copies. Skip names starting with `_` or `.`, names containing `.syncthing`, symlinks, and subdirectories. This excludes settings, credentials, trash, backups, and media. Treat filenames literally, including spaces and Git wildcard characters.
3. **Record one snapshot.** Copy eligible files into a temporary private working tree and stage them in a fresh index. Check the source inventory again before publishing. A missing file becomes a deletion. Advance `main` only when the tree changes and the previous commit still matches. Git can infer renames when the contents are sufficiently similar.
4. **Recover automatically.** Prevent overlapping runs. On a missing, unreadable, or unexpectedly empty notes directory, fail the run and preserve the last commit. If a read fails or a file changes while staging, retry on the next run from the last committed state. Log failures and change counts to the system journal without note contents. Start a fresh scan after reboot.

The job must never check out or rewrite live files. Use a read-only view of the notes directory in the systemd service. If the last note is deliberately deleted, the empty-directory safeguard requires operator review before recording that deletion.

## Browse from the Mac

After the baseline exists, use the existing SSH account and substitute the VPS hostname or SSH alias for `YOUR_VPS`. Clone once.

```sh
umask 077
git clone -c push.default=nothing annex@YOUR_VPS:/home/annex/.annex/history.git ~/src/annex-history
```

To refresh before browsing, run `git -C ~/src/annex-history pull --ff-only`. In Emacs, open the clone, run `M-x magit-status`, press `l l` for the log, and press Return on a commit to inspect changes. The clone works offline through its last update. Treat it as a reading copy. The existing app SSH account also has write access, so this is a convention.

For a single note, follow its history or search the collection for a phrase.

```sh
cd ~/src/annex-history
git log --follow -p -- "202401151432 Creativity.md"
git log -S "distributed cognition" --oneline
git log --diff-filter=D --summary
```

**Recover a paragraph.** Find the revision in Magit, open the old file, and copy the passage into the current note in Annex. For a deleted note, inspect the parent of the deletion commit and use the filename it had then. Save through Annex or the synced editor. The next snapshot records the recovery and preserves the intervening history.

## Rollout and acceptance

For an existing host, run the following from `ansible/` with the normal admin SSH key and a verified host key. The first command stages the files. Confirm Syncthing has finished syncing before starting the baseline service.

```sh
ansible-playbook provision.yml -i 'YOUR_VPS,' -u annex-admin --tags history -e history_stage_only=true
ssh annex-admin@YOUR_VPS 'sudo systemctl start annex-history.service && sudo journalctl -u annex-history.service -n 5'
```

Check the count in the journal and clone as described above. Then enable the timer.

```sh
ansible-playbook provision.yml -i 'YOUR_VPS,' -u annex-admin --tags history
ssh annex-admin@YOUR_VPS 'systemctl list-timers annex-history.timer'
```

Full provisioning enables the timer by default. The service runs after boot and at five-minute calendar intervals. With an empty collection, it retries on the next timer tick. Use `sudo systemctl disable --now annex-history.timer` to stop scheduling and `sudo systemctl stop annex-history.service` to stop an active run. Reapplying the history tasks enables it again.

Run `python3 test/history_snapshot.py` for disposable repository checks. Use the following checklist for integration testing.

| Check | Expected result |
| --- | --- |
| Baseline, then two idle runs | One commit containing only eligible notes. A fresh clone opens on `main`. |
| Edit in Annex and sync another edit from the Mac | Both changes appear after reaching the VPS and completing a snapshot. |
| Rename and delete test notes | The current tree matches the live files. Earlier contents remain readable. |
| Include a symlink, a conflict copy, and a filename with brackets | Only eligible regular files appear, with their exact names and contents. |
| Interrupt staging, remove access to the folder, then restore access | No partial or mass-deletion commit. The next successful run captures outstanding changes once. |
| Reboot and rerun provisioning | The timer resumes against the same repository and retains prior commits. |
| Recover a passage through Magit | The restored text reaches Annex and appears in a subsequent snapshot. |

On the VPS, verify the baseline file count, clone over SSH, then enable the timer. Confirm a scheduled change and an idle run. Check disk use and job duration after the first week. To roll back, disable the timer and stop the service. Retain the private repository for inspection.

Defer the in-app history browser, automatic Mac pulls, direct pushes, per-note commits, and offsite replication until experience with the snapshots shows a need.
