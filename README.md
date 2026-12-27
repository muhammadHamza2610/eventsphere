# EventSphere – Smart Event Management & Ticketing System

> **Discover. Book. Experience.**

EventSphere is a full-stack SaaS event management, interactive seat selection, QR-code ticketing, real-time analytics, and multi-role administration platform built with **React 19 + TypeScript + Vite + Tailwind CSS**, **Node.js + Express + Socket.IO**, and **MySQL (`mysql2`)**.

## Key Features
- **Public SaaS Website:** Premium responsive landing page with hero search, featured/upcoming/trending events, 10 categories, testimonials, newsletter signup, About, Contact, Privacy, and Terms pages.
- **Full Authentication & RBAC:** Registration, Login, Logout, Forgot/Reset Password, Email Verification, JWT auth, `bcryptjs` hashing, and role protection for `super_admin`, `organizer`, `attendee`, and `staff`.
- **Interactive Seat Selection Map:** Real-time seat states (Available, VIP, Selected, Reserved with 10-min TTL, Booked, Disabled) locked inside MySQL transactions to prevent double-booking.
- **Cryptographic QR Tickets & PDF Passes:** Every confirmed ticket receives an HMAC-signed QR payload (`ES1|...`), displayed in-app and downloadable as a styled server-generated PDF pass.
- **Staff QR Scanner Console (`/scanner`):** Camera scanning (`html5-qrcode`) + manual code entry, event-scoped authorization, atomic transactional check-in (zero duplicate entry), and live Socket.IO check-in log.
- **Flexible Payment Adapter:** Clearly labelled **Test / Sandbox Payment Simulator** (HMAC-verified server confirmation, never collects card numbers), **Cash / Manual confirmation**, **Free passes**, and a clean webhook adapter for Stripe/JazzCash/EasyPaisa.
- **Organizer Console (`/organizer/dashboard`):** Create/edit/duplicate/publish events, banner uploads, ticket tiers, attendee management with CSV export, and real-time Recharts revenue analytics.
- **Super Admin Console (`/admin/dashboard`):** Platform KPIs, event approvals & featuring, user/organizer/role management, bookings, refunds, review moderation, settings, and audit logs.
- **Dark & Light Theme:** Full system-aware theme toggle persisted across sessions.

## Project Structure
```text
├── frontend/          # React 19 + TypeScript + Vite + Tailwind CSS v4
│   └── src/
│       ├── components/  # Reusable UI (Navbar, Footer, EventCard, SeatMap, DataTable, Modal, etc.)
│       ├── context/     # Auth, Theme, Toast, Socket.IO providers
│       ├── layouts/     # Public & Dashboard sidebar layouts
│       ├── pages/       # public, auth, attendee, organizer, admin, scanner
│       ├── services/    # Axios client & URL resolvers
│       ├── types/       # Shared TypeScript interfaces
│       └── utils/       # Formatters & helpers
├── backend/           # Node.js + Express + Socket.IO REST API
│   ├── src/
│   │   ├── config/      # Environment & MySQL connection pool
│   │   ├── controllers/ # Auth, Events, Bookings, Tickets, Organizer, Admin, Misc
│   │   ├── middleware/  # JWT auth, RBAC, Multer uploads, Zod validation, errors
│   │   ├── routes/      # Modular Express routers
│   │   ├── scripts/     # initDb.js & seedDb.js
│   │   ├── services/    # QR, PDF, Payment Adapter, Email, Seat Lock, Notifications, Audit
│   │   ├── sockets/     # Scoped Socket.IO rooms
│   │   ├── utils/       # Errors, response envelopes, helpers
│   │   └── validators/  # Zod request schemas
│   └── tests/           # Node test runner unit tests
├── database/
│   └── schema.sql     # 28 normalized InnoDB tables with FKs, indexes & constraints
├── uploads/           # Local banner/avatar storage (includes 7 generated event covers)
├── deploy/            # PM2, Nginx, VPS deploy script & deployment checklist
├── docs/              # Architecture, SRS, ER Diagram, UML/DFD, API Ref, Manuals
├── docker-compose.yml # Full MySQL 8 + Backend + Frontend container stack
└── .env.example       # Environment configuration template
```

## Quick Start (Local Development)

### 1. Database Setup (MySQL 8+ or MariaDB 10.6+)
Configure `backend/.env` from `.env.example`:
```bash
cp .env.example backend/.env
```
Then initialize the 28-table schema and load realistic Pakistan seed data (22 events, 10 categories, 9 users, sample bookings & QR tickets):
```bash
cd backend
npm install
npm run db:reset
```

### 2. Start Backend API & Socket.IO
```bash
cd backend
npm run dev
# API: http://localhost:5000/api/health
```

### 3. Start Frontend
```bash
cd frontend
npm install
npm run dev
# App: http://localhost:5173
```

### 4. Local Development Demo Accounts
> **Security Note:** Never deploy default demo accounts to a public production server without rotating/removing them first.

Default seeded password (configurable via `SEED_DEMO_PASSWORD`): `EventSphere@2026!`
| Role | Email | Dashboard |
|------|-------|-----------|
| Super Admin | `admin@eventsphere.pk` | `/admin/dashboard` |
| Event Organizer | `organizer@eventsphere.pk` | `/organizer/dashboard` |
| Tech Organizer | `techorg@eventsphere.pk` | `/organizer/dashboard` |
| Attendee | `attendee@eventsphere.pk` | `/dashboard` |
| Gate Staff / Scanner | `staff@eventsphere.pk` | `/scanner` |

Promo codes seeded for testing: `WELCOME15` (15% off), `SPHERE500` (PKR 500 off orders >= PKR 2,500).

## Testing & Production Build
```bash
# Backend unit tests
cd backend && npm test

# Frontend TypeScript check & production Vite build
cd frontend && npm run lint && npm run build
```

## Deployment
See [`deploy/DEPLOYMENT_CHECKLIST.md`](deploy/DEPLOYMENT_CHECKLIST.md) for:
- **Docker Compose:** `docker compose up -d --build`
- **Ubuntu VPS (Nginx + PM2 + MySQL + Let's Encrypt):** `bash deploy/deploy-vps.sh yourdomain.com`
- **Split PaaS:** Vercel/Netlify (`frontend/vercel.json`, `frontend/public/_redirects`) + Render/Railway (`backend/Dockerfile`) + Managed MySQL.

## Documentation
- [Overview & Architecture](docs/01-overview-and-architecture.md)
- [Software Requirements Specification](docs/02-srs.md)
- [Database ER Diagram & Schema](docs/03-database-er-diagram.md)
- [UML & DFD Diagrams](docs/04-system-diagrams.md)
- [REST API Reference](docs/05-api-documentation.md)
- [Manuals & Testing Guide](docs/06-manuals-and-testing.md)
