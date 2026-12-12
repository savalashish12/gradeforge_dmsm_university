"""010 course wing and term_type

Revision ID: f1a2b3c4d5e6
Revises: 19717913f353
Create Date: 2026-12-11
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, Sequence[str], None] = 'eabb9db38798'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('courses', sa.Column('wing', sa.String(length=20), nullable=True))
    op.add_column('courses', sa.Column('term_type', sa.String(length=20), nullable=False, server_default='semester'))


def downgrade() -> None:
    op.drop_column('courses', 'term_type')
    op.drop_column('courses', 'wing')
