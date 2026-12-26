"""add_firebase_and_location_fields

Revision ID: a1b2c3d4e5f6
Revises: 08a7578900d9
Create Date: 2026-12-25 22:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, None] = "08a7578900d9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema for Firebase Phone Auth, structured addresses, and saved addresses."""
    with op.batch_alter_table("users") as batch_op:
        batch_op.alter_column("email", existing_type=sa.String(length=255), nullable=True)
        batch_op.add_column(sa.Column("firebase_uid", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("address_label", sa.String(length=32), nullable=False, server_default="Home"))
        batch_op.add_column(sa.Column("house_flat_no", sa.String(length=120), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("building_name", sa.String(length=120), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("floor", sa.String(length=64), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("landmark", sa.String(length=255), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("street", sa.String(length=255), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("locality", sa.String(length=120), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("state", sa.String(length=120), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("postal_code", sa.String(length=32), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("country", sa.String(length=64), nullable=False, server_default="India"))
        batch_op.add_column(sa.Column("location_accuracy_m", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("location_timestamp", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("location_confirmed", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("profile_completed", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.create_index(op.f("ix_users_firebase_uid"), ["firebase_uid"], unique=True)

    op.create_table(
        "saved_addresses",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("label", sa.String(length=32), nullable=False),
        sa.Column("formatted_address", sa.String(length=500), nullable=False),
        sa.Column("house_flat_no", sa.String(length=120), nullable=False),
        sa.Column("building_name", sa.String(length=120), nullable=False),
        sa.Column("floor", sa.String(length=64), nullable=False),
        sa.Column("landmark", sa.String(length=255), nullable=False),
        sa.Column("street", sa.String(length=255), nullable=False),
        sa.Column("locality", sa.String(length=120), nullable=False),
        sa.Column("city", sa.String(length=64), nullable=False),
        sa.Column("state", sa.String(length=120), nullable=False),
        sa.Column("postal_code", sa.String(length=32), nullable=False),
        sa.Column("country", sa.String(length=64), nullable=False),
        sa.Column("lat", sa.Float(), nullable=True),
        sa.Column("lng", sa.Float(), nullable=True),
        sa.Column("is_default", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_saved_addresses_user_id"), "saved_addresses", ["user_id"], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_saved_addresses_user_id"), table_name="saved_addresses")
    op.drop_table("saved_addresses")
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_index(op.f("ix_users_firebase_uid"))
        batch_op.drop_column("profile_completed")
        batch_op.drop_column("location_confirmed")
        batch_op.drop_column("location_timestamp")
        batch_op.drop_column("location_accuracy_m")
        batch_op.drop_column("country")
        batch_op.drop_column("postal_code")
        batch_op.drop_column("state")
        batch_op.drop_column("locality")
        batch_op.drop_column("street")
        batch_op.drop_column("landmark")
        batch_op.drop_column("floor")
        batch_op.drop_column("building_name")
        batch_op.drop_column("house_flat_no")
        batch_op.drop_column("address_label")
        batch_op.drop_column("firebase_uid")
        batch_op.alter_column("email", existing_type=sa.String(length=255), nullable=False)
