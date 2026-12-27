# EventSphere – Deployment Checklist & Live Verification

## 1. Hosting Architecture Options
- **Option A (Single Ubuntu VPS – Recommended):** Ubuntu 22.04/24.04 + Nginx + Node.js 20+ + PM2 + MySQL 8 + Let's Encrypt SSL.
- **Option B (Split PaaS):** Frontend on **Vercel / Netlify** (`frontend/vercel.json`, `frontend/public/_redirects`), Backend on **Render / Railway** (`backend/Dockerfile`), Database on **Managed MySQL** (PlanetScale/Railway/Aiven/DigitalOcean).

## 2. Included Deployment Files
- `deploy/ecosystem.config.cjs` – PM2 production process manager configuration
- `deploy/nginx-eventsphere.conf` – Nginx reverse proxy (SPA fallback + `/api` + `/socket.io` WebSocket + `/uploads` + security headers)
- `deploy/deploy-vps.sh` – Automated Ubuntu VPS provisioning & deployment script
- `backend/Dockerfile` – Production Node.js container
- `frontend/Dockerfile` & `frontend/nginx.conf` – Production static SPA container
- `docker-compose.yml` – Full stack (MySQL 8 + Backend + Frontend)
- `frontend/vercel.json` – Vercel SPA fallback routing
- `frontend/public/_redirects` – Netlify SPA fallback routing

## 3. Environment Secrets Required Before Going Live
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (restricted non-root MySQL user)
- `JWT_SECRET` (64-char random hex string)
- `PAYMENT_WEBHOOK_SECRET` (64-char random hex string)
- `CORS_ORIGIN` (exact public frontend HTTPS domain)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (optional for live emails)
- `SEED_DEMO_PASSWORD` (rotate/remove seeded admin credentials before public launch!)

## 4. Post-Deployment Verification Checks
1. `GET https://your-domain/api/health` returns `200 healthy` with `"database": "connected"`.
2. Public homepage loads over HTTPS with valid SSL certificate.
3. User registration & login succeed; invalid credentials return `401`.
4. Event search, category filter, and seat map load live MySQL data.
5. Complete booking flow issues unique QR code & PDF ticket downloads.
6. Scanner verifies valid ticket once and rejects duplicate scan (`409`).
7. PM2 logs (`pm2 logs eventsphere-api`) show zero uncaught errors.
