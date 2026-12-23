# PARKWISE — Smart Parking Management System
Version 1.0 — Local project / demonstration

A complete source-code package based on the original PARKWISE frontend,
Java backend, images and MySQL database. No demo data is stored in the browser.
The server is the source of truth.

## 1. Requirements
- Java 17 JDK (not just a JRE), IntelliJ IDEA and Maven (IntelliJ bundled Maven is fine).
- MySQL 8 on port 3306 (WampServer is fine); MySQL Workbench is optional.
- Payara Micro 6.2025.5 (the JAR you downloaded previously).
- Python 3 on Windows (the `py` command), for serving the static frontend.
- Free local ports 8081 (API) and 5500 (frontend).
- Optional: Node.js to run the mocked frontend tests.

## 2. Database — do not delete your existing data
**If your parkwise database already exists:** open `database/upgrade-final.sql`
in MySQL Workbench and run it using your privileged database connection.
This adds the payment event audit table and preserves the existing records.

**For a fresh installation only:** run `database/parkwise.sql`. It creates
eight tables and seeds 3 sample parking areas and 7 spaces, but does not
create a default user or administrator password.

Use your existing application DB user (`parkwise_app`) and its actual password.
It needs SELECT, INSERT, UPDATE and DELETE privileges on parkwise.*.
Creating the schema/migration requires a privileged account; the website
does not need database-administrator privileges.

## 3. Open and build with IntelliJ
Extract this entire ZIP into a new folder. Open `PARKWISE-FINAL` in IntelliJ
(File > Open). The root pom.xml is a Maven aggregator; the actual WAR is built
by backend/pom.xml. Import Maven projects if prompted. Set SDK 17.

In the Maven tool window: PARKWISE project > Lifecycle > clean, then package.
Alternatively, open backend/pom.xml as a Maven project and run those two goals.
From a terminal with standalone Maven installed: `mvn clean package`.

Wait for BUILD SUCCESS and verify `backend/target/parkwise.war` exists.

## 4. Start the backend (Windows PowerShell)
Keep MySQL running. Stop any older Parkwise Payara server (Ctrl+C).

From the extracted root folder in IntelliJ's PowerShell terminal:
```powershell
.\start-backend.ps1
```
Enter the MySQL username, JDBC URL and your actual password if prompted.
Use the same working URL you used before. The default is
jdbc:mysql://127.0.0.1:3306/parkwise. If your previously successful local
connection used sslMode=DISABLED and allowPublicKeyRetrieval=true, that URL
is a development-only workaround on the local PC; do not use it for a
remote database or production.

If the script cannot run on your PC, execute these commands instead from
the root:
```powershell
$env:PARKWISE_DB_USER = "parkwise_app"
$env:PARKWISE_DB_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "MySQL password" -AsSecureString)).Password
$env:PARKWISE_DB_URL = "jdbc:mysql://127.0.0.1:3306/parkwise"
java -jar "$HOME\Downloads\payara-micro-6.2025.5.jar" --deploy backend/target/parkwise.war --contextroot parkwise --port 8081 --nocluster
```
Replace the JDBC URL with the URL that already connected successfully on
your computer, if needed. Never paste real credentials in a chat or commit
them to Git. Wait until Payara is ready.

Check the API in a separate terminal:
```powershell
curl.exe -i http://127.0.0.1:8081/parkwise/api/areas
```
Expected: HTTP 200 and JSON parking areas.

## 5. Start frontend
New IntelliJ terminal, from the extracted root folder:
```powershell
.\start-frontend.ps1
```
Or:
```powershell
cd frontend
py -m http.server 5500 --bind 127.0.0.1
```
Open **http://127.0.0.1:5500/src/index.html** and use Ctrl+F5 if replacing an old build.
Both sides intentionally use 127.0.0.1. Do not open the HTML as file://
or switch the hostname to localhost; the API's CORS allowlist is local and exact.

## 6. Test driver
1. Register with a test email and 12–128 character password; then log out/log in.
2. Add a vehicle. Find a space and make a future reservation.
3. Test cancellation on a separate future reservation.
4. To test check-in, set the start a few minutes ahead of the current
   Morocco time and an end time later that day; wait until start and check in.
5. Extend the active reservation if desired. Check out. The server creates
   a Pending payment record based on the booked price.
6. Download the payment record. Reload each screen to verify persistence.
   Profile editing and password change require the existing password.

## 7. Create your own admin account
Register a separate account in the site. Sign out. In a privileged MySQL
Workbench session, select the account you created, and replace the example
email below with its real email (do not promote someone else's account):
```sql
USE parkwise;
SELECT id,name,email,role FROM users;
UPDATE users SET role='ADMIN' WHERE email='your-admin-email@example.com';
SELECT id,name,email,role FROM users;
```
Verify exactly one intended account was updated. Log into that account.
The Admin Dashboard opens automatically. Administrators can manage roles
(except their own), parking areas, individual spaces and per-space prices,
review reservations/entry-exit logs, and record manual payments.

To complete the payment test, only after actually collecting the payment
(or in a clearly identified local test simulation), choose Payment Management
> Confirm cash. This records Pending → Paid, adds an audited event, and
makes a paid receipt available in the driver's Payments page. Record refund
only after the refund is actually made outside the app (or in the test).
This project never charges a card or sends money.

## 8. Documentation and tests
- `docs/UML.md`: Mermaid use cases, class model, ERD and sequence diagram.
- `docs/PROJECT-REPORT.md`: project description, architecture and scope.
- `docs/TESTING.md`: detailed functional/security checklist.
- `backend/README.md`: API reference and request shapes.
- `node tests/frontend-mock.cjs`: 32 frontend scenarios (mock API + small DOM).
- `py tests/api-smoke.py`: optional live local API smoke test; see prompt,
  uses an isolated test account and leaves its test records in the DB.

## Scope and limitations
This is a local, complete source package for the parking-management workflow,
not a deployment certified for production. The original site's USD display
and design have been preserved. Prices are based on booked time and the rate
fixed when creating a reservation. The homepage artwork may show an illustrative
number; use its live metrics below the picture for real counts.

Manual cash recording and refund logging are implemented. Internet payment
processing requires a payment-provider account, credentials, verified webhooks,
and separate production integration. No automatic card charges are simulated.
Email recovery/verification, real email notifications and hardware
plate recognition are not integrated. Profile/password changes are supported;
changing the password invalidates the current session, not all other sessions.
The booking form uses same-day start/end; an active reservation can extend
across midnight subject to the server's <24 hour limit. The server defaults
to Africa/Casablanca for booking times. Historical trend charts are not
invented: the admin dashboard uses actual current data and reservation counts.

Validation during preparation: 32 mocked frontend scenarios passed,
JavaScript syntax checks passed, Java sources type-checked against temporary
Jakarta API signatures with Java 17 source/target settings, and the actual
Java PBKDF2 hash/verify test passed. The real Maven dependencies, Payara/MySQL
runtime and live browser are not available in this workspace. You must build
and run the real integration tests locally before calling the project fully
verified.
