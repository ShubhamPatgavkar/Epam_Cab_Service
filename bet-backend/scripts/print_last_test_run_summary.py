"""Print the latest pytest run summary from the logging DB."""
from __future__ import annotations

import os
import sys
from datetime import datetime

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, ROOT_DIR)

from tests.logging_db import DbQuery, LOG_DB_PATH, RouteCall, SessionLocal, TestCase, TestRun  # noqa: E402


def _fmt_dt(value: datetime | None) -> str:
    return value.isoformat(sep=" ", timespec="seconds") if value else "-"


def main() -> int:
    with SessionLocal() as db:
        run = db.query(TestRun).order_by(TestRun.id.desc()).first()
        if not run:
            print("No test runs found.")
            return 1

        total_tests = db.query(TestCase).filter(TestCase.run_id == run.id).count()
        passed = (
            db.query(TestCase)
            .filter(TestCase.run_id == run.id, TestCase.outcome == "passed")
            .count()
        )
        failed = (
            db.query(TestCase)
            .filter(TestCase.run_id == run.id, TestCase.outcome == "failed")
            .count()
        )
        skipped = (
            db.query(TestCase)
            .filter(TestCase.run_id == run.id, TestCase.outcome == "skipped")
            .count()
        )
        errors = (
            db.query(TestCase)
            .filter(TestCase.run_id == run.id, TestCase.outcome == "error")
            .count()
        )
        route_calls = db.query(RouteCall).filter(RouteCall.run_id == run.id).count()
        db_queries = db.query(DbQuery).filter(DbQuery.run_id == run.id).count()

        print(f"Log DB: {LOG_DB_PATH}")
        print(f"Run ID: {run.id}")
        print(f"Tag: {run.tag or '-'}")
        print(f"Started: {_fmt_dt(run.started_at)}")
        print(f"Finished: {_fmt_dt(run.finished_at)}")
        print(
            "Tests: total={total} passed={passed} failed={failed} skipped={skipped} errors={errors}".format(
                total=total_tests,
                passed=passed,
                failed=failed,
                skipped=skipped,
                errors=errors,
            )
        )
        print(f"Route calls: {route_calls}")
        print(f"DB queries: {db_queries}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
