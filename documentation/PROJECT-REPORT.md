# PARKWISE — Smart Parking Management System
## Project report (editable draft)

### 1. Context and objective
PARKWISE is a local web application for finding parking spaces, booking a time
slot and managing a parking session. Drivers can use registered vehicles and
consult payment records. Facility administrators can manage parking capacity,
rates and access history. The goal is to centralize a parking workflow and
avoid double booking of the same space.

### 2. Functional requirements
- Public parking availability and account creation.
- Driver and administrator authentication; administrators have separate permissions.
- CRUD of a driver's vehicles, and CRUD of areas/spaces by administrators.
- Reservation creation, cancellation, check-in, extension and check-out.
- Server-calculated cost and generation of a pending payment record at checkout.
- Manual cash payment confirmation and refund recording with administrator audit.
- Dashboard and live reports, user role administration, entry/exit history.

### 3. Technical architecture
The presentation layer is HTML/CSS/JavaScript (the supplied Parkwise design).
Java REST resources on Payara Micro implement the application and business
logic. JDBC accesses MySQL through parameterized statements. The project uses
Maven to build a WAR and an HttpOnly server-side session for authentication.
The browser fetches JSON from the REST API; no demo state replaces database
records. The local frontend and API use ports 5500 and 8081 on 127.0.0.1.

### 4. Relational database and business rules
The eight tables are users, vehicles, areas, spots, reservations, payments,
activity and payment_events. Primary and foreign keys preserve relationships.
Uniqueness prevents duplicate email, vehicle plate and space label on a floor.
The server locks the relevant spot and vehicle during reservation creation,
checks overlapping reservations, and persists bookings atomically. The price
equals the booked duration times the rate stored at reservation creation.
Cancellation and check-in are validated server-side. Check-out records exit
activity and creates exactly one pending payment. Manual payment transitions
are recorded with the administrator ID and time.

### 5. Access control and validation
Passwords are salted and hashed with PBKDF2-HMAC-SHA256 (600000 iterations).
The server validates request data and checks account ownership for private
records and the current database role before administrator operations. Session
cookies are HttpOnly; the API restricts local cross-origin requests and requires
a custom header on writes. These measures are appropriate for this development
setup; production additionally requires HTTPS, stronger deployment controls,
rate limiting, logging/monitoring, email verification and a security review.

### 6. Testing and results
The frontend was syntax checked and 32 mock API/DOM tests passed, including
authentication, role gating, vehicle/parking management, reservation lifecycle,
manual payment state changes and error handling. Java sources were compiled
against temporary API signatures for a Java 17 source/target check; real Java
password hashing and verification were tested. Full compilation with the
actual Jakarta API dependency, Payara startup, database migrations, authentic
browser session behavior and live MySQL transaction tests remain to be performed
on the target PC using docs/TESTING.md. No production test is claimed.

### 7. Limitations and future work
Payments are manual records and not a real online gateway; password recovery
by email and notifications require mail infrastructure; camera license-plate
recognition requires hardware or an authorized recognition service. Historical
analytics require additional collected data and aggregated APIs. The booking
form currently captures a same-day booking, with extensions handled by date/time.
The currency is USD, retained from the original design.

### 8. Conclusion
The source package implements a coherent parking-management workflow,
with shared database-backed data and role-based access. The local deployment
and live testing checklist must be completed to obtain a verified demonstration.
