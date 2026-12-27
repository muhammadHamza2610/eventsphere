# EventSphere – Software Requirements Specification (SRS)

## 1. Purpose
EventSphere provides an end-to-end digital event lifecycle platform supporting discovery, interactive seat reservation, online booking, QR pass generation, real-time gate validation, organizer analytics, and super-admin governance.

## 2. User Roles
| Role | Key Capabilities |
|------|------------------|
| **Super Admin** | Manage users/organizers, approve/reject events, feature events, moderate reviews, process refunds, configure platform settings, inspect audit logs. |
| **Event Organizer** | Create/edit/duplicate/submit events, define ticket tiers & seating layouts, upload banners, monitor real-time sales & analytics, confirm cash payments, export attendee CSV. |
| **Attendee** | Browse/search/filter events, save wishlist, reserve seats, apply coupons, checkout (Test Sandbox / Cash / Free), view QR codes, download PDF tickets, cancel/request refund, submit verified reviews. |
| **Event Staff / Scanner** | Access assigned events, scan QR codes via camera or manual code entry, verify ticket authenticity, perform one-time transactional check-ins, monitor live check-in feed. |

## 3. Functional Requirements
- **FR-01:** JWT authentication with bcrypt hashing, password reset tokens, email verification, and role-based route protection.
- **FR-02:** Full-text & faceted event search by name, category, city, venue, date, and price range with pagination and sorting.
- **FR-03:** Interactive seat map supporting Available, VIP, Selected, Reserved (10-min TTL), Booked, and Disabled states.
- **FR-04:** Signed QR-code payload (`ES1|code|eventId|token|hmac`) stored in MySQL and exported as styled PDF passes.
- **FR-05:** Atomic check-in preventing simultaneous duplicate validation across multiple gate scanners.
- **FR-06:** Real-time Socket.IO updates for live seat availability, ticket sales, notifications, and scanner activity.
- **FR-07:** Post-attendance verified reviews (1–5 stars, one review per user per event) with admin moderation.

## 4. Non-Functional Requirements
- **Security:** Helmet headers, CORS allowlist, rate limiting, Zod validation, parameterized SQL, audit logging, no raw card data storage.
- **Responsiveness:** Fully adaptive layout for mobile, tablet, laptop, and desktop viewports with dark/light theme persistence.
- **Reliability:** Graceful shutdown, database health checks (`/api/health`), PM2 auto-restart configuration.
