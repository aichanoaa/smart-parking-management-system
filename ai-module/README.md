# PARKWISE – AI / ANPR module

Python service: YOLO plate detection → EasyOCR text recognition → secured HTTP request to the Java Jakarta EE backend.

## 1. Important: trained YOLO weights

The repository does **not** include `models/best.pt`. Add a YOLO model trained for license-plate detection before testing recognition. A generic COCO model is not a reliable license-plate detector.

For Moroccan deployment, validate the model and OCR on a representative dataset containing Moroccan plate layouts, Arabic and Latin characters, different lighting, camera distances, motion blur and viewing angles. Do not claim production accuracy until measured on held-out images.

## 2. Install (Windows PowerShell)

```powershell
cd ai-module
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Copy your trained weights to `ai-module/models/best.pt`.

## 3. Configure Java connection

Copy `.env.example` to `.env` and set a long random `PARKWISE_ANPR_TOKEN`. Set the **same token** in the environment of the Payara/GlassFish process running Java.

The default Java URL is:

```text
http://localhost:8080/parkwise/api/anpr/plate-check
```

If your Payara context root or port differs, change `JAVA_CHECKIN_URL`.

Example PowerShell environment variables for the Python terminal:

```powershell
$env:YOLO_MODEL_PATH = "models/best.pt"
$env:JAVA_CHECKIN_URL = "http://localhost:8080/parkwise/api/anpr/plate-check"
$env:PARKWISE_ANPR_TOKEN = "USE_THE_SAME_LONG_RANDOM_SECRET_AS_JAVA"
$env:MIN_OCR_CONFIDENCE = "0.50"
$env:MIN_DETECTION_CONFIDENCE = "0.50"
```

In the PowerShell terminal that starts Payara, set the matching Java secret before starting/restarting the domain:

```powershell
$env:PARKWISE_ANPR_TOKEN = "USE_THE_SAME_LONG_RANDOM_SECRET_AS_PYTHON"
```

Do not commit real secrets to Git or share them in screenshots.

## 4. Run and test

```powershell
uvicorn main:app --host 127.0.0.1 --port 8001 --reload
```

Open `http://127.0.0.1:8001/docs`.

- `GET /health` checks that the API is running and reports whether the model file exists.
- `POST /anpr/recognize` accepts an image.
- Set `notify_backend=true` to send a sufficiently confident OCR result to Java.

The first recognition request loads YOLO and EasyOCR and may take longer.

## 5. Java integration behavior

Java exposes:

```text
POST /parkwise/api/anpr/plate-check
```

JSON request:

```json
{"plateNumber":"12345A26"}
```

Required headers:

```text
X-Parkwise-Request: 1
X-Parkwise-Token: <shared-secret>
Content-Type: application/json
```

Java compares the normalized plate against reservations valid at the current Morocco-local time. If an `Upcoming` reservation is valid, it reuses the existing booking check-in logic: locks the parking spot, checks availability, changes the reservation to `Active`, and records an `Entry` activity. If the same plate is already checked in, the endpoint returns an idempotent success without adding a duplicate entry event. Otherwise, it denies access.

A successful response includes `authorized`, `reservationId`, `parkingSpot` and `status`. A denial includes `authorized: false` and a message.

## 6. Safety and current limitations

- OCR is probabilistic. Low OCR/detection confidence blocks automatic notification to Java.
- Java, not Python, makes the reservation decision.
- Do not connect this prototype directly to a physical barrier. Add camera authentication, rate limiting, audit logging, anti-spoofing, manual override and operational testing before any real access-control use.
- Current implementation processes uploaded still images. Webcam/RTSP capture, check-out camera flow and live dashboard integration are not implemented yet.
- Moroccan plate recognition must be tested on real, legally obtained sample images. Arabic/Latin reading and plate-format validation may need additional post-processing.
