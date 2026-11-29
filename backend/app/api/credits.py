from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import User
from app.schemas import CreditBalance, CreditTransactionPage
from app.services.credits import list_transactions

router = APIRouter(prefix="/credits", tags=["Credits"])


@router.get("/balance", response_model=CreditBalance)
def balance(user: User = Depends(current_user)) -> CreditBalance:
    return CreditBalance(balance=user.credits_balance)


@router.get("/transactions", response_model=CreditTransactionPage)
def transactions(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = Query(None, min_length=1),
) -> CreditTransactionPage:
    entries, next_cursor = list_transactions(db, user.id, limit, cursor)
    return CreditTransactionPage(items=entries, next_cursor=next_cursor)
