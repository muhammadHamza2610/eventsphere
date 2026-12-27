# EventSphere – Database ER Diagram & Schema Documentation

The MySQL relational database (`database/schema.sql`) contains **28 normalized InnoDB tables** using `utf8mb4_unicode_ci`, primary keys, foreign keys, unique constraints, CHECK constraints, and indexes.

```mermaid
erDiagram
    users ||--o| user_profiles : has
    users ||--o| organizer_profiles : "registers as"
    users ||--o{ events : organizes
    event_categories ||--o{ events : categorizes
    events ||--o{ event_images : displays
    events ||--o{ ticket_types : offers
    events ||--o{ seats : defines
    events ||--o{ event_approvals : logs
    events ||--o{ staff_event_assignments : assigns
    events ||--o{ coupons : scopes
    users ||--o{ bookings : places
    events ||--o{ bookings : receives
    bookings ||--o{ booking_items : contains
    ticket_types ||--o{ booking_items : references
    seats ||--o{ booking_items : "locks"
    seats ||--o{ seat_reservations : holds
    bookings ||--o{ tickets : issues
    bookings ||--o{ payments : settles
    bookings ||--o{ refunds : requests
    tickets ||--o| check_ins : "validated by"
    coupons ||--o{ coupon_redemptions : tracks
    events ||--o{ reviews : collects
    users ||--o{ notifications : receives
    users ||--o| wishlists : owns
    wishlists ||--o{ wishlist_events : saves
    users ||--o{ audit_logs : records
```

## Core Table Groups
1. **Identity & Profiles:** `users`, `user_profiles`, `organizer_profiles`
2. **Catalog & Venues:** `event_categories`, `events`, `event_images`, `ticket_types`, `seats`, `seat_reservations`
3. **Commerce & Ticketing:** `coupons`, `coupon_redemptions`, `bookings`, `booking_items`, `payments`, `refunds`, `tickets`
4. **Operations & Gate Control:** `staff_event_assignments`, `check_ins`, `event_approvals`, `event_reports`
5. **Engagement & Governance:** `reviews`, `notifications`, `wishlists`, `wishlist_events`, `platform_settings`, `audit_logs`, `newsletter_subscribers`, `contact_messages`
