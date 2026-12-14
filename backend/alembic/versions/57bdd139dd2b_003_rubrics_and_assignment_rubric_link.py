"""003 rubrics and assignment rubric link

Revision ID: 57bdd139dd2b
Revises: 7f3a2c1d9e44
Create Date: 2026-09-11 23:40:56.004170

Fresh-clone hardening: SQLite DDL is non-transactional and has no
ALTER ... ADD CONSTRAINT, so table/index creation is guarded and the
assignments FK goes through batch mode on SQLite. Safe to re-run after a
partial failure.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '57bdd139dd2b'
down_revision: Union[str, Sequence[str], None] = '7f3a2c1d9e44'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _inspector():
    return sa.inspect(op.get_bind())


def _has_table(name: str) -> bool:
    return name in _inspector().get_table_names()


def _has_index(table: str, name: str) -> bool:
    return any(ix["name"] == name for ix in _inspector().get_indexes(table))


def _has_column(table: str, name: str) -> bool:
    return any(c["name"] == name for c in _inspector().get_columns(table))


def upgrade() -> None:
    if not _has_table('rubrics'):
        op.create_table('rubrics',
            sa.Column('id', sa.String(length=36), nullable=False),
            sa.Column('institution_id', sa.String(length=36), nullable=False),
            sa.Column('name', sa.String(length=300), nullable=False),
            sa.Column('assignment_type', sa.String(length=20), nullable=False),
            sa.Column('version', sa.Integer(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['institution_id'], ['institutions.id'], ),
            sa.PrimaryKeyConstraint('id')
        )
    if not _has_index('rubrics', 'ix_rubrics_institution_id'):
        op.create_index(op.f('ix_rubrics_institution_id'), 'rubrics', ['institution_id'], unique=False)
    if not _has_table('rubric_criteria'):
        op.create_table('rubric_criteria',
            sa.Column('id', sa.String(length=36), nullable=False),
            sa.Column('rubric_id', sa.String(length=36), nullable=False),
            sa.Column('name', sa.String(length=200), nullable=False),
            sa.Column('weight', sa.Float(), nullable=False),
            sa.Column('max_score', sa.Float(), nullable=False),
            sa.Column('description', sa.String(), nullable=False),
            sa.Column('description_embedding', sa.JSON(), nullable=True),
            sa.ForeignKeyConstraint(['rubric_id'], ['rubrics.id'], ),
            sa.PrimaryKeyConstraint('id')
        )
    if not _has_index('rubric_criteria', 'ix_rubric_criteria_rubric_id'):
        op.create_index(op.f('ix_rubric_criteria_rubric_id'), 'rubric_criteria', ['rubric_id'], unique=False)
    if not _has_column('assignments', 'rubric_id'):
        op.add_column('assignments', sa.Column('rubric_id', sa.String(length=36), nullable=True))
    fks = [fk["name"] for fk in _inspector().get_foreign_keys('assignments')
           if fk.get("constrained_columns") == ["rubric_id"]]
    if not fks:
        if op.get_bind().dialect.name == "sqlite":
            with op.batch_alter_table('assignments', schema=None) as batch_op:
                batch_op.create_foreign_key('fk_assignments_rubric_id', 'rubrics', ['rubric_id'], ['id'])
        else:
            op.create_foreign_key(None, 'assignments', 'rubrics', ['rubric_id'], ['id'])


def downgrade() -> None:
    if _has_table('assignments') and _has_column('assignments', 'rubric_id'):
        if op.get_bind().dialect.name == "sqlite":
            with op.batch_alter_table('assignments', schema=None) as batch_op:
                batch_op.drop_constraint('fk_assignments_rubric_id', type_='foreignkey')
                batch_op.drop_column('rubric_id')
        else:
            op.drop_constraint(None, 'assignments', type_='foreignkey')
            op.drop_column('assignments', 'rubric_id')
    if _has_table('rubric_criteria'):
        op.drop_index(op.f('ix_rubric_criteria_rubric_id'), table_name='rubric_criteria')
        op.drop_table('rubric_criteria')
    if _has_table('rubrics'):
        op.drop_index(op.f('ix_rubrics_institution_id'), table_name='rubrics')
        op.drop_table('rubrics')
