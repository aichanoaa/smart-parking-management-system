import os
import re
import cv2
import numpy as np
from fastapi import FastAPI, File, UploadFile, HTTPException, Form, Header
import hmac
from detector import PlateDetector
from api_client import notify_java_backend

app = FastAPI(title="PARKWISE ANPR API", version="2.0.0")
detector = None


def get_detector():
    global detector
    if detector is None:
        model_path = os.getenv("YOLO_MODEL_PATH", "models/best.pt")
        confidence = float(os.getenv("YOLO_CONFIDENCE", "0.35"))
        try:
            detector = PlateDetector(model_path, confidence)
        except FileNotFoundError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
    return detector


@app.get("/health")
def health():
    model_path = os.getenv("YOLO_MODEL_PATH", "models/best.pt")
    return {"status": "ok", "service": "parkwise-anpr",
            "model_configured": os.path.isfile(model_path), "ocr_enabled": False}


@app.post("/anpr/recognize")
async def recognize_plate(
    file: UploadFile = File(...),
    notify_backend: bool = Form(False),
    plate_number: str | None = Form(None),
    gateway_token: str | None = Header(None, alias="X-Parkwise-Token"),
):
    # PARKWISE_AI_GATEWAY_V1
    if notify_backend:
        expected = os.getenv("PARKWISE_ANPR_TOKEN", "")
        if not expected or not gateway_token or not hmac.compare_digest(
                gateway_token.encode("utf-8"), expected.encode("utf-8")):
            raise HTTPException(status_code=403, detail="Authorized gateway required.")
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Please upload an image file.")
    raw = await file.read()
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise HTTPException(status_code=400, detail="Invalid image file.")

    detections = get_detector().detect(image)
    if not detections:
        return {"success": False, "message": "No license plate detected.", "plate": None}

    best = max(detections, key=lambda item: item["confidence"])
    result = {
        "success": True, "plate": None,
        "detection_confidence": round(best["confidence"], 4),
        "bbox": best["bbox"],
        "message": "Plate detected. OCR is disabled; enter the plate manually.",
    }

    if notify_backend:
        if not plate_number or not plate_number.strip():
            raise HTTPException(status_code=400, detail="Enter plate_number manually.")
        plate = re.sub(r"[^A-Z0-9]", "", plate_number.upper())
        if not 2 <= len(plate) <= 20:
            raise HTTPException(status_code=400, detail="Invalid plate number.")
        minimum = float(os.getenv("MIN_DETECTION_CONFIDENCE", "0.50"))
        if best["confidence"] < minimum:
            result["backend"] = {"sent": False, "message": "Detection confidence too low; manual verification required."}
        else:
            result["plate"] = plate
            result["backend"] = notify_java_backend(plate)
    return result
