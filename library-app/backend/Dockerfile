FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    APP_ENV=prod

WORKDIR /srv
COPY requirements.txt requirements-model.txt ./
# Default image: requirements.txt only (BM25 + intent-classifier assistant). Model image:
#   docker build --build-arg WITH_MODEL=1 .   (adds requirements-model.txt, about 140 MB; ship backend/models/assistant-v1 too)
ARG WITH_MODEL=0
RUN pip install --no-cache-dir -r requirements.txt \
    && if [ "$WITH_MODEL" = "1" ]; then pip install --no-cache-dir -r requirements-model.txt; fi

COPY . .
RUN useradd --system --no-create-home app && chown -R app /srv
USER app

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]
