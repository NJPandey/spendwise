# SpendWise Google Cloud Run + Firestore Notifications Guide

## Architecture Decision: What Goes Where?
- **Compute:** **Google Cloud Run** (`us-central1`, Always Free eligible — 2M requests/mo, 180K vCPU-sec/mo, 360K GiB-sec/mo, scales to zero) running our hardened non-root `node:22-slim` container (`Dockerfile`).
- **Primary Database:** **Turso Cloud (libSQL)** (`5 GB` & `500M` reads/mo free, zero inactivity pause) — keeps all 23 relational SQL tables (`expenses`, `budgets`, `forecasts`, `insights`, `collab`, `auth`) without a NoSQL rewrite.
- **Real-Time Notifications (Optional):** **Cloud Firestore** (`backend/src/modules/notifications/firestore.notifier.ts`) — append-only push alerts (`notifications/{sha256(email)}/items/{id}`) with zero raw email PII in paths.
- **Local Dev & Guest Test Tour:** Stays cleanly on local SQLite / `localStorage`.

---

## One-Time Cloud Run Deployment (Requires `gcloud` + GCP Project)

1. Install the Google Cloud CLI ([docs](https://cloud.google.com/sdk/docs/install)) and sign in:
   ```bash
   gcloud auth login
   gcloud config set project <YOUR_GCP_PROJECT_ID>
   ```
2. Store your existing Turso credentials in Secret Manager (never commit secrets):
   ```bash
   grep '^TURSO_DATABASE_URL=' .env | cut -d= -f2- | gcloud secrets create TURSO_DATABASE_URL --data-file=-
   grep '^TURSO_AUTH_TOKEN='   .env | cut -d= -f2- | gcloud secrets create TURSO_AUTH_TOKEN   --data-file=-
   ```
3. Deploy SpendWise from the hardened `Dockerfile`:
   ```bash
   gcloud run deploy spendwise \
     --region us-central1 \
     --source . \
     --allow-unauthenticated \
     --min-instances 0 \
     --max-instances 3 \
     --cpu 1 \
     --memory 512Mi \
     --port 4000 \
     --set-env-vars "NODE_ENV=production,DB_DRIVER=turso,TRUST_PROXY=true" \
     --set-secrets "TURSO_DATABASE_URL=TURSO_DATABASE_URL:latest,TURSO_AUTH_TOKEN=TURSO_AUTH_TOKEN:latest"
   ```
4. Once your live `https://spendwise-<hash>.a.run.app` URL is verified healthy (`GET /api/v1/health` and `GET /api/v1/database/health`), update `README.md` / `wiki/Home.md` and retire the static GitHub Pages job in `.github/workflows/ci-cd.yml`.
