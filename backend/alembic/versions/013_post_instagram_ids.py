"""Scheduled posts remember the Instagram media they became (id + permalink)

Revision ID: 013_post_instagram_ids
Revises: 012_people_change_requests
Create Date: 2026-11-30 22:30:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '013_post_instagram_ids'
down_revision: Union[str, None] = '012_people_change_requests'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    cols = {c['name'] for c in sa.inspect(op.get_bind()).get_columns('scheduled_posts')}
    if 'instagram_media_id' not in cols:
        op.add_column('scheduled_posts', sa.Column('instagram_media_id', sa.String(64), nullable=True))
    if 'instagram_permalink' not in cols:
        op.add_column('scheduled_posts', sa.Column('instagram_permalink', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('scheduled_posts', 'instagram_permalink')
    op.drop_column('scheduled_posts', 'instagram_media_id')
