"""merge heads p0

Revision ID: b59c14d803c0
Revises: 9f2c41ad08e7, f1a2b3c4d5e6
Create Date: 2026-12-12 18:22:12.103240

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b59c14d803c0'
down_revision: Union[str, Sequence[str], None] = ('9f2c41ad08e7', 'f1a2b3c4d5e6')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
