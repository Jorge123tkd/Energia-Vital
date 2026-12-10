#!/usr/bin/env python3
"""Migration 036: exact Studio revision binding for internal commercial quotes."""
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1] / "migrations"
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.execute("CREATE TABLE commercial_quote_versions(id TEXT PRIMARY KEY,status TEXT NOT NULL)")
migration = ROOT / "036_studio_quote_revision_bindings.sql"
assert migration.is_file(), "Migration 036 missing"
db.executescript(migration.read_text(encoding="utf-8"))

def rejected(sql, params=()):
    try:
        db.execute(sql, params)
    except sqlite3.IntegrityError:
        return
    raise AssertionError("A binding trigger allowed an invalid change")

# Unknown quotes and non-draft quotes cannot acquire a revision binding.
rejected(
    "INSERT INTO studio_quote_revision_bindings VALUES(?,?,?,?,?,?,?)",
    ("missing", "p1", "d1", "g1", "r1", "t1", "t1"),
)
db.execute("INSERT INTO commercial_quote_versions VALUES('q1','draft')")
db.execute(
    "INSERT INTO studio_quote_revision_bindings VALUES(?,?,?,?,?,?,?)",
    ("q1", "p1", "d1", "g1", "r1", "t1", "t1"),
)
# A draft may be edited against a newly confirmed project revision.
db.execute(
    "UPDATE studio_quote_revision_bindings SET revision=?,updated_at=? WHERE quote_id=?",
    ("r2", "t2", "q1"),
)
assert db.execute(
    "SELECT project_id,dossier_id,generation,revision FROM studio_quote_revision_bindings WHERE quote_id='q1'"
).fetchone() == ("p1", "d1", "g1", "r2")

# Once submitted, the revision is immutable and cannot be removed.
db.execute("UPDATE commercial_quote_versions SET status='in_review' WHERE id='q1'")
rejected("UPDATE studio_quote_revision_bindings SET revision='r3' WHERE quote_id='q1'")
rejected("DELETE FROM studio_quote_revision_bindings WHERE quote_id='q1'")
rejected(
    "INSERT INTO studio_quote_revision_bindings VALUES(?,?,?,?,?,?,?)",
    ("q1", "p1", "d1", "g1", "r3", "t3", "t3"),
)
assert db.execute(
    "SELECT revision FROM studio_quote_revision_bindings WHERE quote_id='q1'"
).fetchone() == ("r2",)

# Deleting a draft removes only its own binding; reviewed bindings remain.
db.execute("INSERT INTO commercial_quote_versions VALUES('q2','draft')")
db.execute(
    "INSERT INTO studio_quote_revision_bindings VALUES(?,?,?,?,?,?,?)",
    ("q2", "p2", "d2", "g2", "r1", "t1", "t1"),
)
db.execute("DELETE FROM commercial_quote_versions WHERE id='q2'")
assert db.execute(
    "SELECT 1 FROM studio_quote_revision_bindings WHERE quote_id='q2'"
).fetchone() is None
assert db.execute(
    "SELECT 1 FROM studio_quote_revision_bindings WHERE quote_id='q1'"
).fetchone() is not None
print("PASS migration 036: draft revision binding, controlled rebind, immutable review history and draft cleanup")
