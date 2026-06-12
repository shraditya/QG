"""Initial schema: topic, question, audit_log, document, assignment.

JSON payloads use JSONB; frequently filtered columns are indexed
(question.status, question.topic_id+status, audit timestamp/event_type) —
fixing the full-table-scan issues called out in the legacy schema.

Revision ID: 0001
Revises:
Create Date: 2026-06-13
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

JsonCol = sa.JSON().with_variant(JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "topic",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(150), nullable=False, unique=True),
    )

    op.create_table(
        "question",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("topic_id", sa.Integer(), sa.ForeignKey("topic.id"), nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("options", JsonCol, nullable=False),
        sa.Column("correct_answer", sa.String(500), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("llm_source", sa.String(50), nullable=False),
        sa.Column("generated_at", sa.DateTime(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("tags", JsonCol, nullable=False),
        sa.Column("main_tag", sa.String(100)),
        sa.Column("sub_tags", JsonCol, nullable=False),
        sa.Column("difficulty", sa.String(50)),
        sa.Column("bloom_category", sa.String(100)),
        sa.Column("key_concepts", JsonCol, nullable=False),
        sa.Column("quality_score", sa.Float()),
        sa.Column("quality_scores", JsonCol),
        sa.Column("quality_decision", sa.String(20)),
        sa.Column("diagram_type", sa.String(20)),
        sa.Column("diagram_code", sa.Text()),
        sa.Column("category", sa.String(50)),
        sa.Column("duplicate_of_id", sa.Integer()),
        sa.Column("similarity_score", sa.Float()),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected')", name="ck_question_status"
        ),
    )
    op.create_index("ix_question_status", "question", ["status"])
    op.create_index("ix_question_topic_status", "question", ["topic_id", "status"])
    op.create_index("ix_question_duplicate_of", "question", ["duplicate_of_id"])

    op.create_table(
        "audit_log",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("timestamp", sa.DateTime(), nullable=False),
        sa.Column("event_type", sa.String(50), nullable=False),
        sa.Column("topic_name_requested", sa.String(150)),
        sa.Column("num_requested", sa.Integer()),
        sa.Column("num_generated_valid", sa.Integer()),
        sa.Column("num_generated_invalid", sa.Integer()),
        sa.Column("llm_source", sa.String(50)),
        sa.Column("document_ids_used", sa.String(500)),
        sa.Column("question_id", sa.Integer(), sa.ForeignKey("question.id")),
        sa.Column("details", sa.Text()),
    )
    op.create_index("ix_audit_log_event_type", "audit_log", ["event_type"])
    op.create_index("ix_audit_log_timestamp", "audit_log", ["timestamp"])

    op.create_table(
        "document",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("original_filename", sa.String(255), nullable=False),
        sa.Column("stored_filename", sa.String(255), nullable=False, unique=True),
        sa.Column("filepath_relative", sa.String(512), nullable=False),
        sa.Column("mimetype", sa.String(100)),
        sa.Column("uploaded_at", sa.DateTime(), nullable=False),
        sa.Column("topic_id", sa.Integer(), sa.ForeignKey("topic.id")),
        sa.Column("extraction_error", sa.String(500)),
        sa.Column("extracted_text", sa.Text()),
    )

    op.create_table(
        "assignment",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("topic", sa.String(300), nullable=False),
        sa.Column("summary", sa.Text()),
        sa.Column("total_estimated_time", sa.String(100)),
        sa.Column("total_hours", sa.Float()),
        sa.Column("questions", JsonCol, nullable=False),
        sa.Column("subtopics", JsonCol, nullable=False),
        sa.Column("stats", JsonCol, nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("assignment")
    op.drop_table("document")
    op.drop_table("audit_log")
    op.drop_table("question")
    op.drop_table("topic")
