"""Add question_glams_mapping table (GLAMS import tracking).

Revision ID: 0002
Revises: 0001
Create Date: 2026-06-13
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "question_glams_mapping",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("question_id", sa.Integer(), sa.ForeignKey("question.id"), nullable=False),
        sa.Column("glams_category_id", sa.String(100), nullable=False),
        sa.Column("glams_category_name", sa.String(200)),
        sa.Column("imported_at", sa.DateTime(), nullable=False),
    )
    op.create_index(
        "ix_glams_mapping_question", "question_glams_mapping", ["question_id"]
    )


def downgrade() -> None:
    op.drop_table("question_glams_mapping")
