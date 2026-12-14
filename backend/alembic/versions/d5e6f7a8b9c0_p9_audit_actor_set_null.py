"""P9: audit_log.actor_id nullable + ON DELETE SET NULL (trail survives user removal)."""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d5e6f7a8b9c0"
down_revision: Union[str, None] = "c4d5e6f7a8b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _actor_fk_names() -> list[str]:
    insp = sa.inspect(op.get_bind())
    return [
        fk["name"]
        for fk in insp.get_foreign_keys("audit_log")
        if fk.get("constrained_columns") == ["actor_id"] and fk.get("name")
    ]


def upgrade() -> None:
    old_names = _actor_fk_names()
    with op.batch_alter_table("audit_log", schema=None) as batch_op:
        for name in old_names:
            batch_op.drop_constraint(name, type_="foreignkey")
        batch_op.alter_column("actor_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.create_foreign_key(
            "fk_audit_log_actor_id_users", "users", ["actor_id"], ["id"], ondelete="SET NULL"
        )


def downgrade() -> None:
    with op.batch_alter_table("audit_log", schema=None) as batch_op:
        batch_op.drop_constraint("fk_audit_log_actor_id_users", type_="foreignkey")
        batch_op.alter_column("actor_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.create_foreign_key("audit_log_actor_id_fkey", "users", ["actor_id"], ["id"])
