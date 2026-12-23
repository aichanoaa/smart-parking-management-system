# PARKWISE — UML and data model

## Use cases (actor / system boundary)
```mermaid
flowchart LR
  G["Visitor"] --> A["View parking availability"]
  G --> B["Register / log in"]
  U["Authenticated driver"] --> C["Manage own profile and vehicles"]
  U --> D["Book, cancel, extend reservation"]
  U --> E["Check in / check out"]
  U --> F["View and export payment record"]
  M["Administrator"] --> H["Manage areas, spaces and hourly rates"]
  M --> I["Review users and manage roles"]
  M --> J["Review all bookings and access events"]
  M --> K["Record collected cash / completed refund"]
  M --> L["View dashboard and export report"]
  K --> Q["Payment audit trail"]
```

## Backend class model
```mermaid
classDiagram
 class AuthResource
 class Session
 class Passwords
 class ParkingResource
 class VehicleResource
 class ReservationResource
 class Booking
 class AdminResource
 class ApiFilters
 class Input
 class Db
 AuthResource --> Session
 AuthResource --> Passwords
 AuthResource --> Db
 ParkingResource --> Booking
 ParkingResource --> Db
 VehicleResource --> Session
 VehicleResource --> Db
 ReservationResource --> Session
 ReservationResource --> Booking
 Booking --> Db
 AdminResource --> Session
 AdminResource --> Booking
 AdminResource --> Db
 AuthResource --> Input
 VehicleResource --> Input
 ReservationResource --> Input
 AdminResource --> Input
 ApiFilters ..> AuthResource : request filtering
```

## Entity-relationship diagram
```mermaid
erDiagram
 USERS ||--o{ VEHICLES : owns
 USERS ||--o{ RESERVATIONS : makes
 AREAS ||--o{ SPOTS : contains
 VEHICLES ||--o{ RESERVATIONS : selected
 SPOTS ||--o{ RESERVATIONS : booked
 RESERVATIONS ||--o| PAYMENTS : generates
 RESERVATIONS ||--o{ ACTIVITY : logs
 PAYMENTS ||--o{ PAYMENT_EVENTS : tracks
 USERS ||--o{ PAYMENT_EVENTS : administers
 USERS {
   bigint id PK
   varchar name
   varchar email UK
   varchar password_hash
   enum role
 }
 AREAS {
   bigint id PK
   varchar name UK
   varchar address
   int floors
 }
 SPOTS {
   bigint id PK
   bigint area_id FK
   int floor
   varchar label
   enum category
   enum status
   decimal hourly_rate
 }
 VEHICLES {
   bigint id PK
   bigint user_id FK
   varchar plate UK
   varchar name
   varchar color
   enum category
 }
 RESERVATIONS {
   bigint id PK
   bigint user_id FK
   bigint spot_id FK
   bigint vehicle_id FK
   datetime start_at
   datetime end_at
   enum status
   decimal rate
   decimal amount
 }
 PAYMENTS {
   bigint id PK
   bigint reservation_id FK
   decimal amount
   enum status
   datetime created_at
 }
 ACTIVITY {
   bigint id PK
   bigint reservation_id FK
   varchar plate
   enum direction
   datetime recorded_at
 }
 PAYMENT_EVENTS {
   bigint id PK
   bigint payment_id FK
   bigint admin_id FK
   enum action
   datetime recorded_at
 }
```

## Booking sequence
```mermaid
sequenceDiagram
 actor Driver
 participant UI as JavaScript
 participant API as ReservationResource
 participant S as Session
 participant B as Booking
 participant DB as MySQL
 Driver->>UI: Select location, vehicle, start/end
 UI->>API: POST /reservations with session
 API->>S: Require logged-in user
 API->>B: Validate input and create transaction
 B->>DB: Lock spot and owned vehicle
 B->>DB: Check overlapping reservations
 alt No conflict
   B->>DB: Insert Upcoming booking and commit
   API-->>UI: 201 + reservation
   UI-->>Driver: Reservation history
 else Conflict
   B->>DB: Roll back
   API-->>UI: 409 error
 end
```

## Reservation and payment states
```mermaid
stateDiagram-v2
 [*] --> Upcoming
 Upcoming --> Cancelled: cancel
 Upcoming --> Active: check-in in booked window
 Active --> Active: extend without conflict
 Active --> Completed: check-out
 Completed --> PendingPayment: generate payment record
 PendingPayment --> Paid: admin confirms collected cash
 Paid --> Refunded: admin records completed external refund
```
