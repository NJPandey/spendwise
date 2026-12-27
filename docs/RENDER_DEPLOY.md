# Deploy SpendWise on Render (Free, No Credit Card)

Render hosts the full **NestJS + React Docker container** with free HTTPS, custom domains, and automatic GitHub deploys on every merge to `main` — **no credit card required**.

## One-Time Setup (~2 minutes)

1. Go to https://dashboard.render.com and **Sign in with GitHub**.
2. Click **New + → Blueprint** and select **`NJPandey/spendwise`**.
3. Render automatically reads `render.yaml` (`plan: free`, `region: singapore`, `Dockerfile`, health check `/api/v1/health`).
4. Paste these values from your local gitignored `.env` when prompted:
   - `TURSO_DATABASE_URL` → `libsql://spendwise-anjani-pandey.aws-ap-northeast-1.turso.io`
   - `TURSO_AUTH_TOKEN` → *(from `.env`)*
   - `TURSO_AUTH_TOKEN_RO` → *(from `.env`)*
   - `CORS_ORIGIN` → `https://<your-render-url>.onrender.com`
5. Click **Apply**. Once green, verify:
   - App: `https://<your-render-url>.onrender.com/`
   - API Docs: `https://<your-render-url>.onrender.com/api/docs`
   - Health: `https://<your-render-url>.onrender.com/api/v1/health`
   - Turso DB Check: `https://<your-render-url>.onrender.com/api/v1/database/health`

## Automatic CI/CD
- **Auto-deploy on `main`:** Already enabled in `render.yaml` (`autoDeploy: true`).
- **Deploy only after CI passes (optional):** Disable auto-deploy in Render Settings, copy your **Deploy Hook URL**, and save it as GitHub secret `BACKEND_DEPLOY_HOOK_URL` — `.github/workflows/deploy-backend.yml` will trigger it automatically after the 11-stage CI/CD pipeline turns green.

## Custom Domain (Free)
In Render → Service → **Settings → Custom Domains**, add your domain and follow the CNAME record. Render provisions free TLS certificates automatically.
