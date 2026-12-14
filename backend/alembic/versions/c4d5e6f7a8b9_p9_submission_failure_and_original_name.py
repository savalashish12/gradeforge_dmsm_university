"""P9: submission failure_reason + original_filename for safe uploads/retry."""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c4d5e6f7a8b9"
down_revision: Union[str, None] = "a8b9c0d1e2f3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("submissions", sa.Column("failure_reason", sa.String(length=500), nullable=True))
    op.add_column("submissions", sa.Column("original_filename", sa.String(length=300), nullable=True))


def downgrade() -> None:
    op.drop_column("submissions", "original_filename")
    op.drop_column("submissions", "failure_reason")
