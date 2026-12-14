"""P4: alert_log + users.guardian_email

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, Sequence[str], None] = "c3d4e5f6a7b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "alert_log",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("institution_id", sa.String(length=36), nullable=False),
        sa.Column("student_id", sa.String(length=36), nullable=False),
        sa.Column("alert_type", sa.String(length=30), nullable=False),
        sa.Column("period_key", sa.String(length=16), nullable=False),
        sa.Column("channel", sa.String(length=10), nullable=False),
        sa.Column("status", sa.String(length=12), nullable=False),
        sa.Column("detail", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["institution_id"], ["institutions.id"]),
        sa.ForeignKeyConstraint(["student_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("student_id", "alert_type", "period_key", "channel", name="uq_alert_log_student_type_period_channel"),
    )
    op.create_index("ix_alert_log_institution_id", "alert_log", ["institution_id"])
    op.create_index("ix_alert_log_student_id", "alert_log", ["student_id"])
    op.create_index("ix_alert_log_alert_type", "alert_log", ["alert_type"])
    op.create_index("ix_alert_log_period_key", "alert_log", ["period_key"])
    op.add_column("users", sa.Column("guardian_email", sa.String(length=320), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "guardian_email")
    op.drop_index("ix_alert_log_period_key", table_name="alert_log")
    op.drop_index("ix_alert_log_alert_type", table_name="alert_log")
    op.drop_index("ix_alert_log_student_id", table_name="alert_log")
    op.drop_index("ix_alert_log_institution_id", table_name="alert_log")
    op.drop_table("alert_log")
