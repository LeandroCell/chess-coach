"""clear stored explanations

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-13 10:00:00

The explanation prompt now asks for at most two short sentences (explain/service.py).
Stored explanations are only a cache of the old, longer answers; they are deleted so the
next request asks the model again. Nothing to restore on downgrade.
"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0012"
down_revision: str | Sequence[str] | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("DELETE FROM explanations")


def downgrade() -> None:
    pass
