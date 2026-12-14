"""P1: result_publications + mark_changelog.reason

Revision ID: 9a8b7c6d5e4f
Revises: p0model00001
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "9a8b7c6d5e4f"
down_revision: Union[str, Sequence[str], None] = "p0model00001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "result_publications",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("institution_id", sa.String(length=36), nullable=False),
        sa.Column("subject_id", sa.String(length=36), nullable=False),
        sa.Column("division_id", sa.String(length=36), nullable=False),
        sa.Column("published_by", sa.String(length=36), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["institution_id"], ["institutions.id"]),
        sa.ForeignKeyConstraint(["subject_id"], ["subjects.id"]),
        sa.ForeignKeyConstraint(["division_id"], ["divisions.id"]),
        sa.ForeignKeyConstraint(["published_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("subject_id", "division_id", name="uq_result_publication_subject_division"),
    )
    op.create_index("ix_result_publications_institution_id", "result_publications", ["institution_id"])
    op.create_index("ix_result_publications_subject_id", "result_publications", ["subject_id"])
    op.create_index("ix_result_publications_division_id", "result_publications", ["division_id"])
    op.create_index("ix_result_publications_published_by", "result_publications", ["published_by"])
    op.add_column("mark_changelog", sa.Column("reason", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("mark_changelog", "reason")
    op.drop_index("ix_result_publications_published_by", table_name="result_publications")
    op.drop_index("ix_result_publications_division_id", table_name="result_publications")
    op.drop_index("ix_result_publications_subject_id", table_name="result_publications")
    op.drop_index("ix_result_publications_institution_id", table_name="result_publications")
    op.drop_table("result_publications")
