"""P0 model: users.approval_status + courses.wing NOT NULL

Revision ID: p0model00001
Revises: b59c14d803c0
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "p0model00001"
down_revision: Union[str, Sequence[str], None] = "b59c14d803c0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("approval_status", sa.String(length=20), server_default="approved", nullable=False),
    )
    op.execute("UPDATE courses SET wing = 'ug' WHERE wing IS NULL")
    if op.get_bind().dialect.name == "sqlite":
        with op.batch_alter_table("courses", schema=None) as batch_op:
            batch_op.alter_column(
                "wing",
                existing_type=sa.String(length=20),
                nullable=False,
                server_default="ug",
            )
    else:
        op.alter_column(
            "courses",
            "wing",
            existing_type=sa.String(length=20),
            nullable=False,
            server_default="ug",
        )


def downgrade() -> None:
    if op.get_bind().dialect.name == "sqlite":
        with op.batch_alter_table("courses", schema=None) as batch_op:
            batch_op.alter_column("wing", existing_type=sa.String(length=20), nullable=True)
    else:
        op.alter_column("courses", "wing", existing_type=sa.String(length=20), nullable=True)
    op.drop_column("users", "approval_status")
