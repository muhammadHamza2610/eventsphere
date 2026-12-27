# EventSphere – UML & DFD System Diagrams

## 1. Use Case Diagram

```mermaid
flowchart LR
    Guest(["Guest Visitor"])
    Att(["Attendee"])
    Org(["Event Organizer"])
    Staff(["Gate Staff"])
    Admin(["Super Admin"])

    Guest --> UC1["Browse & Search Events"]
    Guest --> UC2["Register / Login"]
    Guest --> UC3["Subscribe Newsletter & Contact"]

    Att --> UC1
    Att --> UC4["Select Seats & Book Tickets"]
    Att --> UC5["View QR & Download PDF"]
    Att --> UC6["Cancel / Request Refund"]
    Att --> UC7["Review Event & Manage Wishlist"]

    Org --> UC8["Create / Edit / Duplicate Events"]
    Org --> UC9["View Live Sales Analytics"]
    Org --> UC10["Manage Attendees & Export CSV"]

    Staff --> UC11["Scan QR / Manual Ticket Check-In"]

    Admin --> UC12["Approve / Reject / Feature Events"]
    Admin --> UC13["Manage Users, Roles & Refunds"]
    Admin --> UC14["Platform Settings & Audit Logs"]
```

## 2. Ticket Booking & Payment Sequence Diagram

```mermaid
sequenceDiagram
    participant U as Attendee (React)
    participant A as Express API
    participant DB as MySQL (InnoDB)
    participant S as Socket.IO
    participant M as Email Service

    U->>A: POST /api/events/:id/seats/reserve
    A->>DB: BEGIN + SELECT ... FOR UPDATE + reserve (10m TTL)
    DB-->>A: Seats locked
    A->>S: Emit seats:updated
    U->>A: POST /api/bookings
    A->>DB: Verify prices, coupon, decrement inventory, create booking + payment intent (HMAC)
    DB-->>A: booking_id + payment_intent
    U->>A: POST /api/bookings/payments/confirm-sandbox
    A->>DB: Verify HMAC sig, mark paid, generate signed QR tickets
    DB-->>A: Confirmed tickets
    A->>M: Send booking confirmation email
    A->>S: Emit sales:updated & availability:updated
    A-->>U: 200 OK (QR Tickets ready)
```

## 3. QR Check-In Activity Flow

```mermaid
flowchart TD
    A["Staff scans QR or enters Ticket Code"] --> B["Backend parses & checks HMAC signature"]
    B --> C{"Signature & Token Valid?"}
    C -- No --> X1["Reject: Invalid / Tampered QR"]
    C -- Yes --> D["BEGIN TXN: SELECT ticket FOR UPDATE"]
    D --> E{"Authorized for Event?"}
    E -- No --> X2["403 Forbidden"]
    E -- Yes --> F{"Ticket Status == 'valid' AND Paid?"}
    F -- Already Used --> X3["409 ALREADY USED (show timestamp)"]
    F -- Cancelled/Unpaid --> X4["400 Reject Ticket"]
    F -- Valid --> G["UPDATE status='used' + INSERT check_ins + COMMIT"]
    G --> H["Broadcast checkin:new via Socket.IO"]
    H --> I["Show GREEN Valid Confirmation"]
```

## 4. Data Flow Diagram (Level 1)

```mermaid
flowchart TB
    EXT1["Attendees / Organizers / Staff / Admins"]
    P1["1.0 Auth & RBAC"]
    P2["2.0 Event & Inventory Engine"]
    P3["3.0 Booking & Payment Processor"]
    P4["4.0 QR Ticket & Check-In Engine"]
    P5["5.0 Analytics & Reporting"]
    DS1[("MySQL Relational Stores")]

    EXT1 -->|Credentials| P1 --> DS1
    EXT1 -->|Search / Event CRUD| P2 <--> DS1
    EXT1 -->|Booking & Payment Intent| P3 <--> DS1
    EXT1 -->|QR Scan / PDF Request| P4 <--> DS1
    DS1 --> P5 -->|Charts & CSV| EXT1
```
