"""Build superstore.db from data/Global_Superstore2.csv.

Usage:  python3 build.py
Steps:  1) import the CSV unchanged into raw_data (all columns TEXT)
        2) run sql/01_create_tables.sql  (normalized schema)
        3) run sql/02_populate.sql       (transformation, indexes, views)
Only the Python standard library is used.
"""
import csv
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CSV_PATH = ROOT / "data" / "Global_Superstore2.csv"
DB_PATH = ROOT / "superstore.db"


def main():
    if DB_PATH.exists():
        DB_PATH.unlink()
    con = sqlite3.connect(DB_PATH)

    # The CSV is encoded in Windows-1252 (e.g. "Montréal"); store it as UTF-8.
    with open(CSV_PATH, encoding="cp1252", newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        rows = list(reader)
    cols = ", ".join(f'"{h}" TEXT' for h in header)
    con.execute(f"CREATE TABLE raw_data ({cols})")
    marks = ", ".join("?" * len(header))
    con.executemany(f"INSERT INTO raw_data VALUES ({marks})", rows)
    con.commit()
    print(f"raw_data: {len(rows)} rows x {len(header)} columns")

    for name in ("01_create_tables.sql", "02_populate.sql"):
        con.executescript((ROOT / "sql" / name).read_text(encoding="utf-8"))
        print(f"ran {name}")

    con.execute("PRAGMA foreign_keys = ON")
    tables = [r[0] for r in con.execute(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
    for t in tables:
        n = con.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        print(f"  {t:<16} {n:>7}")
    bad = con.execute("PRAGMA foreign_key_check").fetchall()
    print("foreign_key_check violations:", len(bad))
    con.execute("VACUUM")
    con.close()


if __name__ == "__main__":
    main()
