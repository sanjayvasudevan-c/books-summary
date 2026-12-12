from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException

from app.auth import CurrentUser, require_user
from app.cms.deps import get_store
from app.ops.core import RenewError
from app.ops.deps import get_now, get_notifier
from app.ops.service import renew_loan

router = APIRouter()
STATUS = {"not_found": 404, "not_your_loan": 403}


@router.post("/{loan_id}/renew")
def renew(loan_id: str, user: CurrentUser = Depends(require_user), store=Depends(get_store),
          notifier=Depends(get_notifier), now: datetime = Depends(get_now)):
    try:
        return renew_loan(store, notifier, user.uid, loan_id, now)
    except RenewError as exc:
        raise HTTPException(status_code=STATUS.get(exc.code, 409), detail=exc.code)
