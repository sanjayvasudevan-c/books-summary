from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Fail closed: anything not explicitly 'dev' is production.
    app_env: Literal["dev", "prod"] = "prod"
    # Empty domain denies every user (fail closed).
    college_domain: str = ""
    cors_origins: list[str] = []
    gcp_project: str = ""
    scheduler_sa_email: str = ""
    internal_audience: str = ""
    # Cloud Storage bucket for packs (empty = not configured; the emulator host selects the Storage emulator).
    packs_bucket: str = ""
    # Transactional email (Brevo). Empty key = email off; in-app and push notices still go out.
    brevo_api_key: str = ""
    mail_sender: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
