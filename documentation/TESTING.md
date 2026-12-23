# Local acceptance test plan

## Setup
Run database/upgrade-final.sql for existing data, or database/parkwise.sql for
a new database. Build WAR in IntelliJ (Maven clean/package), start MySQL,
Payara and the Python frontend. Read root README.md.

## Functional tests (perform on a test account and isolated test parking area)
| ID | Test | Expected |
|---|---|---|
| F01 | Open home page | Real areas/spaces shown; API unavailable is reported |
| F02 | Register new email | Account created as USER; dashboard opens |
| F03 | Register same email | 409 error, original account unchanged |
| F04 | Login incorrect password | 401, no session |
| F05 | Login valid password and reload | Session retains account |
| F06 | Logout; go directly to dashboard | Redirect to login |
| F07 | Add, edit, delete unattached test vehicle | Database and UI match |
| F08 | Create reservation with future valid window | Upcoming record, correct amount |
| F09 | Try same spot/time or same vehicle/time | 409 conflict |
| F10 | Check in before time | Rejected |
| F11 | Check in during booking | Active + Entry record |
| F12 | Extend active session into another booking | Rejected |
| F13 | Extend valid active session | New end time/amount |
| F14 | Check out active session | Completed + Exit + one Pending payment |
| F15 | Repeat check-out | Rejected, no duplicate payment |
| F16 | Cancel separate Upcoming reservation | Cancelled, slot released |
| F17 | Update profile with current password | New name/email saved |
| F18 | Change password | Current session logged out; old password fails |
| F19 | Driver opens admin page/API | UI blocks, API 403 |
| F20 | Admin creates area and space | Public inventory reflects both |
| F21 | Admin edits price/base status | Price saved; reservation-derived status not stored as base |
| F22 | Admin deletes unused area/space | Deletion succeeds; linked data protected |
| F23 | Admin changes another user's role | Role saved; own-role change rejected |
| F24 | Record cash in local test workflow | Pending → Paid, audit entry |
| F25 | Repeat cash confirmation | 409, no second event |
| F26 | Driver downloads paid receipt | Amount, currency, status and location correct |
| F27 | Admin records completed refund | Paid → Refunded, audit entry |
| F28 | Export dashboard/payment history | CSV reflects actual database rows |

Do not test real payments without permission to handle the funds. Local test
transactions must be identified as test data, not actual payments.

## Security and integrity checks
- Unauthenticated request to /vehicles, /reservations, /payments returns 401.
- A USER's request to /admin/users returns 403.
- A USER cannot edit another user's record by guessing numeric IDs.
- A write without X-Parkwise-Request: 1 returns 403; requests from an unapproved
  website are not allowed to perform credentialed API writes.
- Inspect Workbench: users returned by API exclude password_hash;
  stored password_hash is not plaintext. Do not expose actual hashes.
- Check overlapping booking requests in two independent browser sessions:
  only one request for the same space/time succeeds.
- Check double cash confirmation and repeated checkout cannot produce duplicates.
- Review logs, browser console/network and database state. Use HTTPS and a
  broader security review before any production exposure.

## Automated local checks
From the root: node tests/frontend-mock.cjs (mock API and small simulated DOM).
Optional real integration: py tests/api-smoke.py. It prompts for confirmation,
creates a new test account/vehicle/reservation, cancels it and leaves those
records for inspection. Run only on a local test environment.

## Preparation results
- JavaScript syntax and 32 simulated frontend scenarios: passed.
- Java sources: type check with temporary Jakarta signatures using Java 21
  compiler in Java 17 source/target mode, passed; not the actual Maven build.
- PBKDF2 Java hash/verify/different salt test: passed.
- Original HTML/CSS/image assets checked for local references.
- Actual browser, MySQL, Payara and Maven dependency installation still require
  local testing. A browser launch here could not start because its executable
  was missing. The prepared code is not a live end-to-end certification.
