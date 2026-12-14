"""P0 DB hygiene: delete non-DMSM users/courses + dependents, FK-aware, one transaction."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import text

import app.models.models  # noqa: F401  (register tables on Base.metadata)
from app.core.database import Base, SessionLocal

KEEP_COURSES = ("HSC Science (11-12)", "BSc Computer Science", "MCA")
DMSM_SUFFIX = "%@dmsm.edu"


def main():
    db = SessionLocal()
    try:
        tables = Base.metadata.tables
        edges = {}
        for name, table in tables.items():
            edges[name] = [(fk.parent.name, fk.column.table.name) for fk in table.foreign_keys]

        def pk_col(table):
            cols = list(table.primary_key.columns)
            assert len(cols) == 1, f"{table.name} composite PK not supported"
            return cols[0]

        queue = {name: set() for name in tables}
        queue["users"] = {r[0] for r in db.execute(
            text("SELECT id FROM users WHERE email NOT LIKE :s"), {"s": DMSM_SUFFIX}).fetchall()}
        placeholders = ",".join(f":c{i}" for i in range(len(KEEP_COURSES)))
        params = {f"c{i}": n for i, n in enumerate(KEEP_COURSES)}
        queue["courses"] = {r[0] for r in db.execute(
            text(f"SELECT id FROM courses WHERE name NOT IN ({placeholders})"), params).fetchall()}
        print(f"seed users={len(queue['users'])} courses={len(queue['courses'])}")

        changed = True
        while changed:
            changed = False
            for child_name, fks in edges.items():
                child_pk = pk_col(tables[child_name]).name
                for child_col, parent_name in fks:
                    parent_ids = queue.get(parent_name) or set()
                    if not parent_ids:
                        continue
                    new_ids = set()
                    ids = list(parent_ids)
                    for i in range(0, len(ids), 400):
                        chunk = ids[i:i + 400]
                        ph = ",".join(f":p{j}" for j in range(len(chunk)))
                        pp = {f"p{j}": v for j, v in enumerate(chunk)}
                        rows = db.execute(text(
                            f'SELECT "{child_pk}" FROM "{child_name}" WHERE "{child_col}" IN ({ph})'), pp).fetchall()
                        new_ids.update(r[0] for r in rows)
                    before = len(queue[child_name])
                    queue[child_name] |= new_ids
                    if len(queue[child_name]) > before:
                        changed = True

        depth = {}

        def dep(name, seen):
            if name in depth:
                return depth[name]
            if name in seen:
                return 0
            seen = seen | {name}
            parents = [p for _, p in edges.get(name, [])]
            d = 0 if not parents else 1 + max(dep(p, seen) for p in parents)
            depth[name] = d
            return d

        for n in tables:
            dep(n, set())
        order = sorted(queue, key=lambda n: depth.get(n, 0), reverse=True)

        counts = {}
        for name in order:
            ids = queue[name]
            if not ids:
                continue
            table = tables[name]
            pk = pk_col(table)
            total = 0
            id_list = list(ids)
            for i in range(0, len(id_list), 400):
                chunk = id_list[i:i + 400]
                res = db.execute(table.delete().where(pk.in_(chunk)))
                total += res.rowcount if res.rowcount and res.rowcount > 0 else len(chunk)
            counts[name] = total
        db.commit()
        for name in sorted(counts):
            print(f"deleted {name}: {counts[name]}")
        print("remaining_users", db.execute(text("SELECT count(*) FROM users")).scalar())
        print("remaining_non_dmsm_users", db.execute(text("SELECT count(*) FROM users WHERE email NOT LIKE :s"), {"s": DMSM_SUFFIX}).scalar())
        print("remaining_courses", db.execute(text("SELECT count(*) FROM courses")).scalar())
        print("remaining_non_dmsm_courses", db.execute(text(f"SELECT count(*) FROM courses WHERE name NOT IN ({placeholders})"), params).scalar())
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
