"""add puzzle history

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-11 15:20:00

Copies the existing first tries (puzzle_attempts) into the history, without hints, misses
and time, which were not recorded back then.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0010"
down_revision: str | Sequence[str] | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "puzzle_history",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("puzzle_id", sa.String(length=64), nullable=False),
        sa.Column("finished_at", sa.DateTime(), nullable=False),
        sa.Column("solved", sa.Boolean(), nullable=False),
        sa.Column("gave_up", sa.Boolean(), nullable=False),
        sa.Column("first_try", sa.Boolean(), nullable=False),
        sa.Column("hints_used", sa.Integer(), nullable=True),
        sa.Column("misses", sa.Integer(), nullable=True),
        sa.Column("seconds", sa.Integer(), nullable=True),
        sa.Column("rating_after", sa.Double(), nullable=True),
        sa.ForeignKeyConstraint(
            ["puzzle_id"],
            ["puzzles.id"],
            name=op.f("fk_puzzle_history_puzzle_id_puzzles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_puzzle_history")),
    )
    with op.batch_alter_table("puzzle_history", schema=None) as batch_op:
        batch_op.create_index("ix_puzzle_history_puzzle_id", ["puzzle_id"], unique=False)

    op.execute(
        "INSERT INTO puzzle_history (puzzle_id, finished_at, solved, gave_up, first_try, "
        "rating_after) SELECT puzzle_id, finished_at, solved, 0, 1, rating_after "
        "FROM puzzle_attempts ORDER BY finished_at"
    )


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table("puzzle_history", schema=None) as batch_op:
        batch_op.drop_index("ix_puzzle_history_puzzle_id")

    op.drop_table("puzzle_history")
