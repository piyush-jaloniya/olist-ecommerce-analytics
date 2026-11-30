"""Persist transformed Olist tables as CSV exports and SQLite staging tables."""

from __future__ import annotations

import json
import logging
import shutil
import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

import pandas as pd

from etl.reconcile import reconcile_tables

LOGGER = logging.getLogger(__name__)
REFRESH_DIR = ".staging-refresh"
JOURNAL = "pending.json"


@contextmanager
def recovered_staging(processed_dir: Path) -> Iterator[None]:
    """Recover an interrupted refresh and hold the lock while staging is in use."""
    if not processed_dir.exists():
        yield
        return

    with closing(sqlite3.connect(processed_dir / ".staging-publish.sqlite", timeout=60)) as lock:
        with lock:
            lock.execute("BEGIN IMMEDIATE")
            _recover_refresh(processed_dir)
            yield


def load_tables(
    tables: dict[str, pd.DataFrame],
    processed_dir: Path,
    *,
    raw_tables: dict[str, pd.DataFrame] | None = None,
) -> Path:
    """Build and reconcile the staging outputs before publishing them."""
    processed_dir.mkdir(parents=True, exist_ok=True)
    database_path = processed_dir / "olist_staging.sqlite"
    names = [f"{name}.csv" for name in tables] + [database_path.name]
    with recovered_staging(processed_dir):
        work = processed_dir / REFRESH_DIR
        candidate_dir = work / "candidate"
        candidate_dir.mkdir(parents=True)
        candidate_db = candidate_dir / database_path.name
        try:
            for name, table in tables.items():
                table.to_csv(candidate_dir / f"{name}.csv", index=False)
            with closing(sqlite3.connect(candidate_db)) as connection:
                with connection:
                    for name, table in tables.items():
                        table.to_sql(name, connection, index=False)
            if raw_tables is not None:
                reconcile_tables(raw_tables, tables, candidate_db)
            _publish_refresh(processed_dir, names)
        except BaseException:
            _recover_refresh(processed_dir)
            raise
        try:
            shutil.rmtree(work)
        except OSError:
            LOGGER.warning("Could not remove committed staging work directory %s", work)

    LOGGER.info("Loaded cleaned CSVs and SQLite database at %s", database_path)
    return database_path


def _publish_refresh(processed_dir: Path, names: list[str]) -> None:
    work = processed_dir / REFRESH_DIR
    backup_dir = work / "previous"
    backup_dir.mkdir()
    for name in names:
        current = processed_dir / name
        if current.exists():
            shutil.copy2(current, backup_dir / name)

    # The journal becomes visible only after every backup is ready. Removing it
    # commits the refresh after the last replacement and before backup cleanup.
    draft = work / "pending.tmp"
    draft.write_text(json.dumps(names), encoding="utf-8")
    journal = work / JOURNAL
    draft.replace(journal)
    for name in names:
        (work / "candidate" / name).replace(processed_dir / name)
    journal.unlink()


def _recover_refresh(processed_dir: Path) -> None:
    work = processed_dir / REFRESH_DIR
    if not work.exists():
        return

    journal = work / JOURNAL
    if journal.exists():
        LOGGER.info("Recovering interrupted staging refresh in %s", processed_dir)
        names = json.loads(journal.read_text(encoding="utf-8"))
        for name in reversed(names):
            # A replacement atomically consumes its candidate. A candidate still
            # present means this output never changed and does not need restoring.
            if (work / "candidate" / name).exists():
                continue
            current = processed_dir / name
            backup = work / "previous" / name
            if backup.exists():
                # Keep the backup intact so recovery can itself be interrupted and retried.
                restore = work / "restore.tmp"
                shutil.copy2(backup, restore)
                restore.replace(current)
            else:
                current.unlink(missing_ok=True)
        journal.unlink()
    shutil.rmtree(work)
