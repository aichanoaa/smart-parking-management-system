# PARKWISE ANPR integration summary

## Added
- `ai-module/`: Python FastAPI service with lazy model loading, YOLO detector, EasyOCR, confidence gate and Java HTTP client.
- `backend/src/main/java/ma/parkwise/AnprResource.java`: secured Java endpoint `POST /api/anpr/plate-check`.
- Updated `.env.example`, AI README, backend README and `.gitignore`.

## Reservation decision
Java checks the submitted plate against an `Upcoming` reservation whose time window contains the current `Africa/Casablanca` time. It then delegates to the existing `Booking.transition(..., "check-in", ...)` implementation so the existing spot lock, occupancy checks, reservation state transition and activity log are reused. A repeat scan of a plate already checked in is idempotent.

## Before running
1. Install MySQL and deploy the existing backend as documented in `backend/README.md`.
2. Set `PARKWISE_ANPR_TOKEN` in the environment used to start Payara/GlassFish.
3. Install Python dependencies from `ai-module/requirements.txt`.
4. Put trained license-plate YOLO weights at `ai-module/models/best.pt`.
5. Set the same `PARKWISE_ANPR_TOKEN` and `JAVA_CHECKIN_URL` in the Python process.
6. Start Java, then Python; test `GET /health` and `POST /anpr/recognize` in FastAPI `/docs`.

## Validation performed here
- Python source files pass `py_compile` syntax checks.
- Java Maven compilation was not run because Maven is not installed in this execution environment.
- The trained YOLO weights are not included, so image recognition cannot be run until the correct model is supplied.
- Moroccan plate accuracy has not been measured; test on representative Moroccan plates before demonstrating automatic access.
