import firebase_admin


def init_firebase() -> None:
    """Idempotent Admin SDK init using Application Default Credentials."""
    if not firebase_admin._apps:
        firebase_admin.initialize_app()
