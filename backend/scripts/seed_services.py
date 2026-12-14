"""Seed P6 service types (idempotent). Run after seed_dmsm.py."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.database import SessionLocal  # noqa: E402
from app.models.models import Institution, ServiceType  # noqa: E402

TYPES = [
    ("Bonafide Certificate", "bonafide", True, 3, "bonafide"),
    ("NOC", "noc", True, 5, "noc"),
    ("Character Certificate", "character_certificate", True, 3, "character"),
]


def main():
    db = SessionLocal()
    try:
        inst = db.query(Institution).filter_by(name="DMSM University").first()
        if not inst:
            print("DMSM University not found — run seed_dmsm.py first")
            return
        for name, code, requires_hod, sla_days, template_key in TYPES:
            t = db.query(ServiceType).filter_by(institution_id=inst.id, code=code).first()
            if not t:
                db.add(ServiceType(institution_id=inst.id, name=name, code=code,
                                   requires_hod=requires_hod, sla_days=sla_days,
                                   active=True, template_key=template_key))
        db.commit()
        print("Service types seeded: Bonafide Certificate, NOC, Character Certificate")
    finally:
        db.close()


if __name__ == "__main__":
    main()
