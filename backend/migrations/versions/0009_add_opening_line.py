"""add opening line

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-11 15:40:00

Games stored before get their opening named at the next start (openings/games.py).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0009"
down_revision: str | Sequence[str] | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    with op.batch_alter_table("games", schema=None) as batch_op:
        batch_op.add_column(sa.Column("opening_line", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("opening_named_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table("games", schema=None) as batch_op:
        batch_op.drop_column("opening_named_at")
        batch_op.drop_column("opening_line")
