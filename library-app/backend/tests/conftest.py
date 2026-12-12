import pytest
from fastapi.testclient import TestClient

from app.settings import Settings
from main import create_app

SA = "sched@p.iam.gserviceaccount.com"


def make_settings(**kw) -> Settings:
    base = dict(
        app_env="prod",
        college_domain="college.edu",
        cors_origins=["https://lib.college.edu"],
        scheduler_sa_email=SA,
        internal_audience="https://api",
    )
    base.update(kw)
    return Settings(**base)


@pytest.fixture
def settings() -> Settings:
    return make_settings()


@pytest.fixture
def client(settings) -> TestClient:
    return TestClient(create_app(settings))


@pytest.fixture
def dev_client() -> TestClient:
    return TestClient(create_app(make_settings(app_env="dev")))
