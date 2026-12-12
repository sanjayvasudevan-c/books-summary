# Infra notes (Phase 0)

## Deploy the API to Cloud Run

Authentication is enforced in the app (Firebase ID token on `/v1/*`, Google OIDC on `/internal/*`),
so the service itself is public (`--allow-unauthenticated`) and the bearer check does the gating.

```
gcloud run deploy library-api \
  --source backend \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars APP_ENV=prod,COLLEGE_DOMAIN=college.edu,GCP_PROJECT=<project>,SCHEDULER_SA_EMAIL=<sa>,INTERNAL_AUDIENCE=<service-url> \
  --set-env-vars '^@^CORS_ORIGINS=["https://<web-origin>"]'
```

`APP_ENV` must stay `prod` (the Dockerfile default): `dev` mounts the unauthenticated JSON CRUD under `/api`.

## Cloud Scheduler -> `/internal/*`

```
gcloud scheduler jobs create http library-nightly \
  --schedule "0 2 * * *" --time-zone "Asia/Kolkata" \
  --uri https://<service-url>/internal/ping --http-method POST \
  --oidc-service-account-email <SCHEDULER_SA_EMAIL> \
  --oidc-token-audience <INTERNAL_AUDIENCE>
```

`INTERNAL_AUDIENCE` must equal the audience above; the app only accepts tokens issued for `SCHEDULER_SA_EMAIL`.

## Secrets

Nothing secret is in this repo. Put any future keys in Secret Manager and mount them as env vars
(`--set-secrets`). Never commit `.env` files; only `.env.example`.

## Deferred from Phase 0

- `ratelimit.py` (per-user rate limiting): no cost-bearing routes exist yet.
- App Check verification: deferred with the cost-bearing routes.
- `anthropic` and `google-cloud-aiplatform` dependencies: wait for Phase 4.
