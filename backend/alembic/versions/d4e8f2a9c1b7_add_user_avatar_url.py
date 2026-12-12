from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d4e8f2a9c1b7"
down_revision: Union[str, None] = "c2d9e5f1a8b4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.add_column("users", sa.Column("avatar_url", sa.Text(), nullable=True))

def downgrade() -> None:
    op.drop_column("users", "avatar_url")
