"""add opening theory

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-11 16:20:00

The continuations are computed in the background with Stockfish (openings/theory.py).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0011"
down_revision: str | Sequence[str] | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "opening_theory",
        sa.Column("line", sa.Text(), nullable=False),
        sa.Column("moves", sa.Text(), nullable=False),
        sa.Column("engine", sa.String(length=64), nullable=False),
        sa.Column("settings", sa.String(length=64), nullable=False),
        sa.Column("computed_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("line", name=op.f("pk_opening_theory")),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("opening_theory")
