"""Add auditable, idempotent admin adjustments to the existing credit ledger.

Revision ID: 0002_credit_audit
Revises: 0001_initial
"""

import sqlalchemy as sa

from alembic import op

revision = "0002_credit_audit"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table(
        "users",
        table_args=[sa.CheckConstraint("credits_balance >= 0", name="ck_users_credits_balance")],
    ) as batch:
        batch.create_check_constraint("ck_users_role", "role IN ('user', 'admin')")
    op.create_index("ix_users_created", "users", ["created_at", "id"])
    with op.batch_alter_table("credit_transactions") as batch:
        batch.alter_column("job_id", existing_type=sa.Uuid(), nullable=True)
        batch.add_column(sa.Column("actor_user_id", sa.Uuid(), nullable=True))
        batch.add_column(sa.Column("reason", sa.Text(), nullable=True))
        batch.add_column(sa.Column("idempotency_key", sa.String(128), nullable=True))
        batch.create_foreign_key("fk_credit_actor_user", "users", ["actor_user_id"], ["id"])
        batch.create_check_constraint("ck_credit_amount_nonzero", "amount != 0")
        batch.create_check_constraint("ck_credit_balance_nonnegative", "balance_after >= 0")
        batch.create_check_constraint(
            "ck_credit_kind", "kind IN ('reserve', 'refund', 'adjustment')"
        )
        batch.create_check_constraint(
            "ck_credit_ledger_shape",
            "(kind = 'adjustment' AND job_id IS NULL AND actor_user_id IS NOT NULL "
            "AND reason IS NOT NULL AND idempotency_key IS NOT NULL) "
            "OR (kind = 'reserve' AND amount < 0 AND job_id IS NOT NULL "
            "AND actor_user_id IS NULL AND reason IS NULL AND idempotency_key IS NULL) "
            "OR (kind = 'refund' AND amount > 0 AND job_id IS NOT NULL "
            "AND actor_user_id IS NULL AND reason IS NULL AND idempotency_key IS NULL)",
        )
    op.create_index(
        "uq_credit_adjustment_key",
        "credit_transactions",
        ["actor_user_id", "user_id", "idempotency_key"],
        unique=True,
    )
    op.create_index(
        "ix_credit_user_created", "credit_transactions", ["user_id", "created_at", "id"]
    )


def downgrade() -> None:
    bind = op.get_bind()
    adjustments = bind.scalar(
        sa.text("SELECT count(*) FROM credit_transactions WHERE job_id IS NULL")
    )
    if adjustments:
        raise RuntimeError("Cannot downgrade while admin credit adjustments exist")
    op.drop_index("ix_credit_user_created", table_name="credit_transactions")
    op.drop_index("uq_credit_adjustment_key", table_name="credit_transactions")
    with op.batch_alter_table("credit_transactions") as batch:
        batch.drop_constraint("ck_credit_ledger_shape", type_="check")
        batch.drop_constraint("ck_credit_kind", type_="check")
        batch.drop_constraint("ck_credit_balance_nonnegative", type_="check")
        batch.drop_constraint("ck_credit_amount_nonzero", type_="check")
        batch.drop_constraint("fk_credit_actor_user", type_="foreignkey")
        batch.drop_column("idempotency_key")
        batch.drop_column("reason")
        batch.drop_column("actor_user_id")
        batch.alter_column("job_id", existing_type=sa.Uuid(), nullable=False)
    op.drop_index("ix_users_created", table_name="users")
    with op.batch_alter_table(
        "users",
        table_args=[sa.CheckConstraint("credits_balance >= 0", name="ck_users_credits_balance")],
    ) as batch:
        batch.drop_constraint("ck_users_role", type_="check")
