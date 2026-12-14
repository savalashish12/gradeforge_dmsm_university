"""P2: attendance QR columns

Revision ID: b2c3d4e5f6a7
Revises: 9a8b7c6d5e4f
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = "9a8b7c6d5e4f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("attendance_sessions", sa.Column("mode", sa.String(length=10), server_default="both", nullable=False))
    op.add_column("attendance_records", sa.Column("method", sa.String(length=10), server_default="key", nullable=False))
    op.add_column("attendance_records", sa.Column("device_hash", sa.String(length=128), nullable=True))
    op.add_column("attendance_records", sa.Column("reason", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("attendance_records", "reason")
    op.drop_column("attendance_records", "device_hash")
    op.drop_column("attendance_records", "method")
    op.drop_column("attendance_sessions", "mode")
