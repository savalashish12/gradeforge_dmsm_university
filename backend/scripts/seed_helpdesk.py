"""Seed P7 helpdesk categories (idempotent). Run after seed_dmsm.py."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.database import SessionLocal  # noqa: E402
from app.models.models import Institution, TicketCategory  # noqa: E402

CATEGORIES = [
    ("Login/Account", "admin", {"urgent": 4, "high": 8, "normal": 24, "low": 48}),
    ("Attendance Correction", "hod", {"urgent": 2, "high": 4, "normal": 24, "low": 48}),
    ("Marks Query", "hod", {"urgent": 4, "high": 8, "normal": 24, "low": 72}),
    ("Documents", "admin", {"urgent": 4, "high": 8, "normal": 24, "low": 72}),
    ("Placement", "tp_officer", {"urgent": 4, "high": 8, "normal": 24, "low": 72}),
    ("Technical", "admin", {"urgent": 2, "high": 4, "normal": 12, "low": 48}),
    ("Other", "admin", {"urgent": 8, "high": 24, "normal": 48, "low": 96}),
]


def main():
    db = SessionLocal()
    try:
        inst = db.query(Institution).filter_by(name="DMSM University").first()
        if not inst:
            print("DMSM University not found — run seed_dmsm.py first")
            return
        for name, role, sla in CATEGORIES:
            c = db.query(TicketCategory).filter_by(institution_id=inst.id, name=name).first()
            if not c:
                db.add(TicketCategory(institution_id=inst.id, name=name,
                                      default_assignee_role=role, sla_hours=sla, active=True))
        db.commit()
        print("Helpdesk categories seeded: " + ", ".join(n for n, _, _ in CATEGORIES))
    finally:
        db.close()


if __name__ == "__main__":
    main()
