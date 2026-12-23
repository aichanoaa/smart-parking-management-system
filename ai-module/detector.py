from pathlib import Path
from ultralytics import YOLO

class PlateDetector:
    """YOLO license-plate detector; weights must be trained for license plates."""
    def __init__(self, model_path="models/best.pt", confidence=0.35):
        if not Path(model_path).is_file():
            raise FileNotFoundError(f"YOLO weights not found: {model_path}. Add trained plate weights.")
        self.model = YOLO(model_path)
        self.confidence = confidence

    def detect(self, image):
        results = self.model.predict(image, conf=self.confidence, verbose=False)
        detections = []
        height, width = image.shape[:2]
        for result in results:
            if result.boxes is None:
                continue
            for box in result.boxes:
                x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
                x1, y1 = max(0, x1), max(0, y1)
                x2, y2 = min(width, x2), min(height, y2)
                if x2 <= x1 or y2 <= y1:
                    continue
                crop = image[y1:y2, x1:x2]
                if crop.size:
                    detections.append({"bbox": [x1, y1, x2, y2], "confidence": float(box.conf[0]), "crop": crop})
        return detections
