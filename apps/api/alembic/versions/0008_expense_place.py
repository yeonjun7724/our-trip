"""expenses.place_id — link a shared expense to the itinerary place it was spent at

Revision ID: 0008
Revises: 0007
"""
import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("expenses", sa.Column("place_id", sa.String(32), sa.ForeignKey("places.id", ondelete="SET NULL"), nullable=True))
    op.create_index("ix_expenses_place_id", "expenses", ["place_id"])


def downgrade() -> None:
    op.drop_index("ix_expenses_place_id", table_name="expenses")
    op.drop_column("expenses", "place_id")
