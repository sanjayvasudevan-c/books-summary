"""Cloud Functions (Python): defence in depth for sign-up.

`beforeUserCreated` rejects accounts outside COLLEGE_DOMAIN. Requires the Identity Platform upgrade; Firestore
rules and the FastAPI auth dependency already block unverified and off-domain users without it.
Deploy: `COLLEGE_DOMAIN=<domain> firebase deploy --only functions`.
"""
import os

from firebase_functions import identity_fn
from firebase_functions.options import set_global_options

from domain import check_signup

set_global_options(region="asia-south1", max_instances=2)


@identity_fn.before_user_created()
def before_user_created(event: identity_fn.AuthBlockingEvent) -> None:
    try:
        check_signup(event.data.email, os.environ.get("COLLEGE_DOMAIN", ""))
    except PermissionError as exc:
        raise identity_fn.HttpsError(identity_fn.HttpsErrorCode.PERMISSION_DENIED, str(exc))
