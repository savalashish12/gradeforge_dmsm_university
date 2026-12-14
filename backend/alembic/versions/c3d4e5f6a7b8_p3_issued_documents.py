"""P3: issued_documents

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, Sequence[str], None] = "b2c3d4e5f6a7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "issued_documents",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("institution_id", sa.String(length=36), nullable=False),
        sa.Column("code", sa.String(length=20), nullable=False),
        sa.Column("doc_type", sa.String(length=30), nullable=False),
        sa.Column("student_id", sa.String(length=36), nullable=False),
        sa.Column("issued_by", sa.String(length=36), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("meta", sa.JSON(), nullable=True),
        sa.ForeignKeyConstraint(["institution_id"], ["institutions.id"]),
        sa.ForeignKeyConstraint(["student_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["issued_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
    )
    op.create_index("ix_issued_documents_institution_id", "issued_documents", ["institution_id"])
    op.create_index("ix_issued_documents_code", "issued_documents", ["code"], unique=True)
    op.create_index("ix_issued_documents_doc_type", "issued_documents", ["doc_type"])
    op.create_index("ix_issued_documents_student_id", "issued_documents", ["student_id"])
    op.create_index("ix_issued_documents_issued_by", "issued_documents", ["issued_by"])


def downgrade() -> None:
    op.drop_index("ix_issued_documents_issued_by", table_name="issued_documents")
    op.drop_index("ix_issued_documents_student_id", table_name="issued_documents")
    op.drop_index("ix_issued_documents_doc_type", table_name="issued_documents")
    op.drop_index("ix_issued_documents_code", table_name="issued_documents")
    op.drop_index("ix_issued_documents_institution_id", table_name="issued_documents")
    op.drop_table("issued_documents")
