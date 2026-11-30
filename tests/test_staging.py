from __future__ import annotations

import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
from unittest.mock import patch

import pandas as pd

import run_pipeline
from etl.load import REFRESH_DIR, load_tables, recovered_staging
from etl.reconcile import ReconciliationError
from etl.validate import ValidationError, validate_tables


class StagingTests(unittest.TestCase):
    def test_failed_refresh_preserves_previous_outputs(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            output_dir = Path(directory)
            original = {name: pd.DataFrame({"id": [1, 2]}) for name in ("orders", "order_items")}
            changed = {name: table.iloc[:1] for name, table in original.items()}
            database = load_tables(original, output_dir)
            paths = [database, output_dir / "orders.csv", output_dir / "order_items.csv"]
            expected = [path.read_bytes() for path in paths]

            write_table = pd.DataFrame.to_sql

            def fail_second_table(table, name, *args, **kwargs):
                if name == "order_items":
                    raise OSError("Database write failed")
                return write_table(table, name, *args, **kwargs)

            with patch.object(pd.DataFrame, "to_sql", fail_second_table):
                with self.assertRaisesRegex(OSError, "Database write failed"):
                    load_tables(changed, output_dir)
            self.assertEqual(expected, [path.read_bytes() for path in paths])

            with patch("etl.load.reconcile_tables", side_effect=ReconciliationError("Row mismatch")):
                with self.assertRaisesRegex(ReconciliationError, "Row mismatch"):
                    load_tables(changed, output_dir, raw_tables=original)
            self.assertEqual(expected, [path.read_bytes() for path in paths])

            replace = Path.replace

            def fail_database_publish(source, target):
                if source.name == database.name:
                    raise OSError("Database could not be replaced")
                return replace(source, target)

            with patch.object(Path, "replace", fail_database_publish):
                with self.assertRaisesRegex(OSError, "Database could not be replaced"):
                    load_tables(changed, output_dir)
            self.assertEqual(expected, [path.read_bytes() for path in paths])
            self.assertFalse((output_dir / REFRESH_DIR).exists())

    def test_model_recovers_after_interrupted_publication_and_recovery(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            output_dir = root / "data" / "processed"
            tables = {name: pd.DataFrame({"id": [1, 2]}) for name in ("orders", "order_items")}
            database = load_tables(tables, output_dir)
            paths = [database, output_dir / "orders.csv", output_dir / "order_items.csv"]
            expected = [path.read_bytes() for path in paths]
            self._interrupt_process(output_dir, """
                import pandas as pd
                from etl.load import load_tables

                replace = Path.replace

                def interrupt(source, target):
                    result = replace(source, target)
                    if source.name == 'olist_staging.sqlite':
                        os._exit(73)
                    return result

                with patch.object(Path, 'replace', interrupt):
                    tables = {name: pd.DataFrame({'id': [3]}) for name in ('orders', 'order_items')}
                    load_tables(tables, output_dir)
            """)
            self.assertNotEqual(expected, [path.read_bytes() for path in paths])

            self._interrupt_process(output_dir, """
                from etl.load import recovered_staging

                replace = Path.replace

                def interrupt(source, target):
                    result = replace(source, target)
                    if source.name == 'restore.tmp':
                        os._exit(73)
                    return result

                with patch.object(Path, 'replace', interrupt):
                    with recovered_staging(output_dir):
                        pass
            """)

            def check_staging(staging_path, star_path, sql_dir):
                self.assertEqual(database, staging_path)
                self.assertEqual(expected, [path.read_bytes() for path in paths])
                self.assertFalse((output_dir / REFRESH_DIR).exists())

            with (
                patch.object(run_pipeline, "__file__", str(root / "run_pipeline.py")),
                patch.object(sys, "argv", ["run_pipeline.py", "model"]),
                patch.object(run_pipeline, "build_star", side_effect=check_staging) as build_star,
            ):
                run_pipeline.main()
            build_star.assert_called_once()

    def test_interrupted_first_load_does_not_leave_published_files(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            output_dir = Path(directory)
            self._interrupt_process(output_dir, """
                import pandas as pd
                from etl.load import load_tables

                replace = Path.replace

                def interrupt(source, target):
                    result = replace(source, target)
                    if source.name == 'orders.csv':
                        os._exit(73)
                    return result

                with patch.object(Path, 'replace', interrupt):
                    load_tables({'orders': pd.DataFrame({'id': [1]})}, output_dir)
            """)
            self.assertTrue((output_dir / "orders.csv").exists())
            with recovered_staging(output_dir):
                self.assertFalse((output_dir / "orders.csv").exists())
                self.assertFalse((output_dir / "olist_staging.sqlite").exists())
                self.assertFalse((output_dir / REFRESH_DIR).exists())

    def _interrupt_process(self, output_dir: Path, script: str) -> None:
        setup = """\
import os
import sys
from pathlib import Path
from unittest.mock import patch

output_dir = Path(sys.argv[1])
"""
        result = subprocess.run(
            [sys.executable, "-c", setup + textwrap.dedent(script), str(output_dir)],
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.assertEqual(73, result.returncode, result.stderr)

    def test_item_money_must_be_present_and_finite(self) -> None:
        tables = {
            "orders": pd.DataFrame({"order_id": ["o"], "customer_id": ["c"]}),
            "order_items": pd.DataFrame({"order_id": ["o"], "order_item_id": [1],
                                         "product_id": ["p"], "seller_id": ["s"],
                                         "price": [1.0], "freight_value": [0.0]}),
            "payments": pd.DataFrame(columns=["order_id", "payment_sequential", "payment_type"]),
            "reviews": pd.DataFrame(columns=["order_id", "review_score"]),
            "customers": pd.DataFrame({"customer_id": ["c"], "customer_unique_id": ["person"]}),
            "products": pd.DataFrame({"product_id": ["p"], "product_category_name": ["unknown"]}),
            "sellers": pd.DataFrame({"seller_id": ["s"]}),
            "geolocation": pd.DataFrame(columns=["geolocation_zip_code_prefix", "geolocation_lat", "geolocation_lng"]),
            "category_translation": pd.DataFrame({"product_category_name": ["unknown"]}),
        }
        validate_tables(tables)
        for column in ("price", "freight_value"):
            for invalid in (float("nan"), float("inf"), float("-inf")):
                with self.subTest(column=column, value=invalid):
                    corrupted = dict(tables)
                    corrupted["order_items"] = tables["order_items"].assign(**{column: invalid})
                    with self.assertRaisesRegex(ValidationError, rf"order_items\.{column}"):
                        validate_tables(corrupted)
