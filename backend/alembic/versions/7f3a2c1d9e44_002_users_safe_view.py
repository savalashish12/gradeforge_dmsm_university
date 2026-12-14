"""002 users safe view (hides password_hash, shows names + institution).

Revision ID: 7f3a2c1d9e44
Revises: 219899a2d491
"""
from alembic import op

revision = "7f3a2c1d9e44"
down_revision = "219899a2d491"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # v_users_public: everything pgAdmin should show, WITHOUT credentials.
    # password_hash never leaves this view — open it instead of users.
    # SQLite has no CREATE OR REPLACE VIEW — DROP+CREATE there (fresh clones).
    view_sql = """
        CREATE VIEW v_users_public AS
        SELECT u.id,
               u.name,
               u.email,
               u.role,
               u.institution_id,
               i.name  AS institution_name,
               i.domain AS institution_domain,
               u.created_at
        FROM users u
        JOIN institutions i ON i.id = u.institution_id
    """
    if op.get_bind().dialect.name == "sqlite":
        op.execute("DROP VIEW IF EXISTS v_users_public")
        op.execute(view_sql)
    else:
        op.execute(view_sql.replace("CREATE VIEW", "CREATE OR REPLACE VIEW"))


def downgrade() -> None:
    op.execute("DROP VIEW IF EXISTS v_users_public")
