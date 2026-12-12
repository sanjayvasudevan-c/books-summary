from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.internal import router as internal_router
from app.api.v1 import router as v1_router
from app.settings import Settings, get_settings

DEV_ORIGINS = ["http://localhost:8081", "http://localhost:19006"]


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    dev = settings.app_env == "dev"

    app = FastAPI(
        title="Library Navigator API",
        version="1.0.0",
        description="Backend API for Library Navigator 3D App",
    )
    app.dependency_overrides[get_settings] = lambda: settings

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[*settings.cors_origins, *(DEV_ORIGINS if dev else [])],
        allow_credentials=False,
        allow_methods=["*"] if dev else ["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.get("/health")
    def health_check():
        return {"status": "ok", "service": "library-backend"}

    app.include_router(v1_router, prefix="/v1")
    app.include_router(internal_router, prefix="/internal")

    if dev:
        # Legacy unauthenticated JSON CRUD for local development only.
        from app.api.dev_mock import router as dev_mock_router

        app.include_router(dev_mock_router, prefix="/api")

    return app


app = create_app()
