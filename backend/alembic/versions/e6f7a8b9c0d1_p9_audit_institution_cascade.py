"""P9: audit_log rows belong to their institution — CASCADE on institution delete."""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "e6f7a8b9c0d1"
down_revision: Union[str, None] = "d5e6f7a8b9c0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _fk_names(table: str, column: str) -> list[str]:
    insp = sa.inspect(op.get_bind())
    return [
        fk["name"]
        for fk in insp.get_foreign_keys(table)
        if fk.get("constrained_columns") == [column] and fk.get("name")
    ]


def upgrade() -> None:
    old = _fk_names("audit_log", "institution_id")
    with op.batch_alter_table("audit_log", schema=None) as batch_op:
        for name in old:
            batch_op.drop_constraint(name, type_="foreignkey")
        batch_op.create_foreign_key(
            "fk_audit_log_institution_id", "institutions", ["institution_id"], ["id"], ondelete="CASCADE"
        )


def downgrade() -> None:
    with op.batch_alter_table("audit_log", schema=None) as batch_op:
        batch_op.drop_constraint("fk_audit_log_institution_id", type_="foreignkey")
        batch_op.create_foreign_key(
            "audit_log_institution_id_fkey", "institutions", ["institution_id"], ["id"]
        )
