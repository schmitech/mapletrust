"""Management commands: python -m app.cli <command>."""

import argparse
import sys
import time

from sqlalchemy import func, select, text

from app.core.config import get_settings
from app.core.database import SessionLocal, engine
from app.core.logging import configure_logging


def wait_db(timeout: int = 60) -> None:
    deadline = time.time() + timeout
    while True:
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return
        except Exception:
            if time.time() > deadline:
                print("Database not reachable", file=sys.stderr)
                sys.exit(1)
            time.sleep(1)


def migrate() -> None:
    from alembic import command
    from alembic.config import Config

    command.upgrade(Config("alembic.ini"), "head")


def is_seeded() -> bool:
    from app.models import Customer

    with SessionLocal() as db:
        return (db.scalar(select(func.count(Customer.id))) or 0) > 0


def seed(if_empty: bool) -> None:
    from seed.generate import seed_database

    if is_seeded():
        msg = "Database already contains data; use 'make reset' to restore the original dataset."
        print(msg)
        if if_empty:
            return
        sys.exit(1)
    with SessionLocal() as db:
        summary = seed_database(db)
    print("Seeded:", ", ".join(f"{k}={v}" for k, v in summary.items()))


def reset() -> None:
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
    engine.dispose()
    migrate()
    seed(if_empty=False)


def main() -> None:
    configure_logging(get_settings().log_level)
    parser = argparse.ArgumentParser(prog="app.cli")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("wait-db")
    sub.add_parser("migrate")
    s = sub.add_parser("seed")
    s.add_argument("--if-empty", action="store_true")
    sub.add_parser("reset")
    sub.add_parser("process-payments")
    args = parser.parse_args()

    wait_db()
    if args.cmd == "migrate":
        migrate()
    elif args.cmd == "seed":
        seed(args.if_empty)
    elif args.cmd == "reset":
        reset()
    elif args.cmd == "process-payments":
        from app.services.accounts import local_today
        from app.services.payments import process_due_payments

        with SessionLocal() as db:
            print(process_due_payments(db, local_today()))


if __name__ == "__main__":
    main()
