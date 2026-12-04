"""Add feedback table for tester feedback (Priority 1).

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-05

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "feedback",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("feature", sa.String(length=200), nullable=True),
        sa.Column("page", sa.String(length=500), nullable=True),
        sa.Column("feedback", sa.Text, nullable=False),
        sa.Column("device", sa.Text, nullable=True),
        sa.Column("url", sa.String(length=1000), nullable=True),
        sa.Column("user_agent", sa.Text, nullable=True),
        sa.Column("language", sa.String(length=35), nullable=True),
        sa.Column("timezone", sa.String(length=64), nullable=True),
        sa.Column("screen", sa.String(length=32), nullable=True),
        sa.Column("client_timestamp", sa.String(length=64), nullable=True),
        sa.Column("user_id", sa.Integer, nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_feedback_user_id", "feedback", ["user_id"])
    op.create_index("ix_feedback_created_at", "feedback", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_feedback_created_at", table_name="feedback")
    op.drop_index("ix_feedback_user_id", table_name="feedback")
    op.drop_table("feedback")
