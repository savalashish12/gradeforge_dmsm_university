"""005 human reviews table

Revision ID: a1b2c3d4e5f6
Revises: 99e1dc832591
Create Date: 2026-09-12 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = '99e1dc832591'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'human_reviews',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('evaluation_id', sa.String(length=36), nullable=False),
        sa.Column('instructor_id', sa.String(length=36), nullable=False),
        sa.Column('criteria_id', sa.String(length=36), nullable=False),
        sa.Column('action', sa.String(length=20), nullable=False),
        sa.Column('edited_score', sa.Float(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('reviewed_at', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['evaluation_id'], ['evaluations.id']),
        sa.ForeignKeyConstraint(['instructor_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_human_reviews_evaluation_id'), 'human_reviews', ['evaluation_id'], unique=False)
    op.create_index(op.f('ix_human_reviews_instructor_id'), 'human_reviews', ['instructor_id'], unique=False)
    op.create_index(op.f('ix_human_reviews_criteria_id'), 'human_reviews', ['criteria_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_human_reviews_criteria_id'), table_name='human_reviews')
    op.drop_index(op.f('ix_human_reviews_instructor_id'), table_name='human_reviews')
    op.drop_index(op.f('ix_human_reviews_evaluation_id'), table_name='human_reviews')
    op.drop_table('human_reviews')
