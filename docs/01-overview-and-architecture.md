# EventSphere – System Overview & Architecture

**Tagline:** *Discover. Book. Experience.*

EventSphere is a full-stack Smart Event Management & Ticketing SaaS platform built with React (TypeScript, Vite, Tailwind CSS), Node.js, Express.js, Socket.IO, and MySQL.

## High-Level Architecture Diagram

```mermaid
flowchart LR
    subgraph Client["Frontend (React 19 + TypeScript + Vite)"]
        PUB["Public Website"]
        ATT["Attendee Dashboard"]
        ORG["Organizer Console"]
        ADM["Admin Console"]
        SCN["QR Scanner Console"]
    end

    subgraph Server["Backend (Node.js + Express + Socket.IO)"]
        API["REST API (/api/*)"]
        AUTH["JWT + RBAC Middleware"]
        WS["Socket.IO Real-Time Hub"]
        QR["QR & PDF Ticket Engine"]
        PAY["Payment Adapter (Sandbox / Cash / Gateway)"]
        MAIL["Nodemailer (SMTP / Dev Preview)"]
    end

    subgraph Data["Persistence Layer"]
        DB[("MySQL 8 / MariaDB 11.4 (InnoDB, 28 tables)")]
        FS["Uploads Storage (/uploads)"]
    end

    Client -->|HTTPS / Axios + Bearer JWT| API
    Client <-->|WebSocket| WS
    API --> AUTH --> DB
    API --> QR --> DB
    API --> PAY --> DB
    API --> MAIL
    API --> FS
    API --> WS
```

## Key Architectural Guarantees
1. **ACID Transactions:** Ticket booking, seat locking (`FOR UPDATE`), and ticket check-ins execute inside MySQL InnoDB transactions so overselling, seat double-booking, and duplicate QR check-ins are impossible even under concurrent requests.
2. **Server-Side Authority:** Pricing, coupon discounts, fees, user roles, and payment verification signatures are computed and validated strictly on the backend.
3. **Real-Time Sync:** Socket.IO broadcasts scoped updates to event availability rooms (`event:<id>`), organizer sales dashboards (`organizer:<id>`), and authorized check-in rooms (`event:ops:<id>`).
4. **Role-Based Access Control:** Four distinct roles (`super_admin`, `organizer`, `attendee`, `staff`) enforced on both frontend routes and backend API middleware.
