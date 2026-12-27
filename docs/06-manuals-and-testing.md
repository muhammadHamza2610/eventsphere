# EventSphere – Manuals & Testing Guide

## User Manual (Attendee)
1. Browse events on **Home** or **Explore Events** using keyword, category, city, date, and sort filters.
2. Open an event to pick ticket quantities or select exact seats from the **Interactive Seat Map**.
3. Apply a promo code (e.g. `WELCOME15` or `SPHERE500`) if eligible.
4. Checkout using the **Test Sandbox Simulator** (demo mode), **Cash / Manual**, or **Free** pass.
5. Visit **Dashboard → My Bookings & QR** to view QR codes, download styled **PDF passes**, or cancel eligible bookings.
6. After attending, post a **1–5 star verified review** on the event page.

## Organizer Manual
1. Sign up as an **Event Organizer** or use the local dev organizer account.
2. Open **Organizer Console → Create Event** to set title, venue, banner image, schedule, ticket tiers, and optional seat grid.
3. Submit events for Super Admin approval. Once published, track real-time sales via **Overview** & **Revenue Analytics** charts.
4. Search attendees, confirm cash bookings, and click **Export CSV** for spreadsheets.

## Gate Staff Scanner Manual
1. Open `/scanner` and select your assigned event and gate name.
2. Click **Start Camera** to scan QR tickets live, or enter a ticket code manually (e.g. `TKT-...`).
3. Green = valid check-in succeeded; Amber = **ALREADY USED** (blocked); Red = invalid/tampered/wrong event.

## Admin Manual
1. Open `/admin/dashboard` to monitor platform KPIs, approve/reject pending events, and feature top events.
2. Manage user statuses, roles, and organizer verification under **Users & Organizers**.
3. Process refund requests, moderate reviews, configure service fee / currency under **Platform Settings**, and review **Audit Logs**.

## Testing Report
| Test Case | Layer | Result |
|-----------|-------|--------|
| Pricing subtotal / discount / fee / tax accuracy | Unit (`backend/tests/core.test.js`) | Pass |
| Negative price guard when discount > subtotal | Unit | Pass |
| Sandbox payment HMAC verification & tamper rejection | Unit | Pass |
| Signed QR payload parse & tamper detection | Unit | Pass |
| Manual ticket code normalization | Unit | Pass |
| Booking ref, slugify & CSV escaping helpers | Unit | Pass |
| TypeScript check & Vite production build | Frontend Build | Run via `npm run build` |
| End-to-end DB + API workflows | Live Integration | Requires running MySQL instance (`npm run db:reset`) |
