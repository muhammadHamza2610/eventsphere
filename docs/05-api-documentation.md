# EventSphere – REST API Reference

Base URL: `http://localhost:5000/api` (or `https://your-domain/api` in production).
All authenticated routes require `Authorization: Bearer <JWT_TOKEN>`.

## Response Envelope
```json
{
  "success": true,
  "message": "Success",
  "data": {},
  "meta": { "total": 22, "page": 1, "limit": 9, "totalPages": 3 }
}
```

## Endpoints

### Health
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/health` | Public | API & MySQL connectivity health check |

### Authentication (`/auth`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/auth/register` | Public | Register attendee or organizer account |
| POST | `/auth/login` | Public | Authenticate and obtain JWT |
| POST | `/auth/logout` | Public | Clear session cookie |
| GET | `/auth/me` | Auth | Fetch current user profile |
| PUT | `/auth/profile` | Auth | Update profile & organizer details |
| POST | `/auth/avatar` | Auth | Upload profile avatar (`multipart/form-data`) |
| POST | `/auth/forgot-password` | Public | Issue password reset link |
| POST | `/auth/reset-password` | Public | Reset password with token |
| POST | `/auth/verify-email` | Public | Verify email with token |

### Events (`/events`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/events` | Public | Search, filter (`q`, `category`, `city`, `venue`, `date`, `featured`, `trending`, `sort`, `page`, `limit`) |
| GET | `/events/categories` | Public | List active categories with event counts |
| GET | `/events/cities` | Public | List cities with published event counts |
| GET | `/events/:id` | Public | Full event details by ID or slug |
| GET | `/events/:id/seats` | Public | Live seat map statuses |
| POST | `/events/:id/seats/reserve` | Auth | Lock seats for 10 minutes |
| POST | `/events` | Organizer/Admin | Create event with ticket tiers & optional seats |
| PUT | `/events/:id` | Owner/Admin | Update event details & ticket inventory |
| PATCH | `/events/:id/status` | Owner/Admin | Change event status |
| POST | `/events/:id/duplicate` | Owner/Admin | Duplicate event as draft |
| DELETE | `/events/:id` | Owner/Admin | Delete draft event |
| POST | `/events/upload-banner` | Organizer/Admin | Upload cover image |
| GET | `/events/:id/reviews` | Public | List event reviews & rating average |
| POST | `/events/:id/report` | Optional Auth | Report inappropriate event |

### Bookings & Payments (`/bookings`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/bookings/validate-coupon` | Auth | Validate coupon discount |
| POST | `/bookings` | Auth | Transactional booking + inventory/seat lock + payment intent |
| POST | `/bookings/payments/confirm-sandbox` | Auth | HMAC-verified Test Sandbox confirmation + QR ticket issuance |
| POST | `/bookings/:id/confirm-cash` | Organizer/Admin | Confirm manual cash booking |
| GET | `/bookings/my-bookings` | Auth | Attendee booking history |
| GET | `/bookings/:id` | Owner/Org/Admin | Booking details with tickets & payments |
| POST | `/bookings/:id/cancel` | Owner/Org/Admin | Cancel booking, restore inventory, optionally request refund |

### Tickets & QR Scanner (`/tickets`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/tickets/:id` | Authorized | Single ticket metadata & QR |
| GET | `/tickets/:id/pdf` | Authorized | Download styled PDF ticket pass |
| GET | `/tickets/scanner/events` | Staff/Org/Admin | Events authorized for scanning |
| GET | `/tickets/scanner/events/:eventId/check-ins` | Staff/Org/Admin | Live check-in list & counters |
| POST | `/tickets/verify` | Staff/Org/Admin | Dry-run QR verification |
| POST | `/tickets/check-in` | Staff/Org/Admin | Atomic one-time transactional check-in |

### Organizer Console (`/organizer`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/organizer/dashboard` | Organizer/Admin | KPI summary & recent orders |
| GET | `/organizer/events` | Organizer/Admin | Organizer's events list |
| GET | `/organizer/analytics` | Organizer/Admin | Daily sales, monthly revenue, tier & event charts |
| GET | `/organizer/attendees` | Organizer/Admin | Searchable attendee registrations |
| GET | `/organizer/attendees/export` | Organizer/Admin | Export attendee list as CSV |

### Admin Console (`/admin`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/admin/dashboard` | Admin | Platform KPIs & revenue trend |
| GET | `/admin/users` | Admin | List/filter all users & organizers |
| PATCH | `/admin/users/:id/status` | Admin | Update status, role, or organizer verification |
| GET | `/admin/events` | Admin | All events including pending approvals |
| PATCH | `/admin/events/:id/approve` | Admin | Approve, reject, unpublish, or feature toggle |
| GET | `/admin/bookings` | Admin | All platform bookings |
| GET | `/admin/refunds` | Admin | List refund requests |
| PATCH | `/admin/refunds/:id` | Admin | Process or reject refund |
| GET | `/admin/reviews` | Admin | All user reviews |
| PATCH | `/admin/reviews/:id` | Admin | Hide, publish, or delete review |
| GET / PUT | `/admin/settings` | Admin | Read / update platform settings |
| GET | `/admin/audit-logs` | Admin | View audit trail |
| POST | `/admin/staff-assignments` | Admin | Assign gate staff to an event |

### Misc (`/`)
- `POST /reviews`, `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`, `GET /wishlist`, `POST /wishlist/:eventId`, `POST /newsletter`, `POST /contact`, `GET /settings/public`
