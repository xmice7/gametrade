from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "c2d9e5f1a8b4"
down_revision: Union[str, None] = "ba441e4a7d2e"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.add_column("services", sa.Column("seller_id", sa.UUID(), nullable=True))
    op.add_column("services", sa.Column("post_payment_message", sa.Text(), nullable=True))
    op.add_column("services", sa.Column("image_url", sa.Text(), nullable=True))
    op.add_column(
        "services",
        sa.Column("auto_delivery", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.add_column(
        "services",
        sa.Column("delivery_items_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column("services", sa.Column("stock_quantity", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_services_seller_id_users",
        "services",
        "users",
        ["seller_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_services_seller_id", "services", ["seller_id"])

def downgrade() -> None:
    op.drop_index("ix_services_seller_id", table_name="services")
    op.drop_constraint("fk_services_seller_id_users", "services", type_="foreignkey")
    op.drop_column("services", "stock_quantity")
    op.drop_column("services", "delivery_items_json")
    op.drop_column("services", "auto_delivery")
    op.drop_column("services", "image_url")
    op.drop_column("services", "post_payment_message")
    op.drop_column("services", "seller_id")
