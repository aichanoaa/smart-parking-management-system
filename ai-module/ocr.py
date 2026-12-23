import re
import cv2
import easyocr

class PlateOCR:
    def __init__(self):
        # Arabic and English support; validate Moroccan formats after OCR.
        self.reader = easyocr.Reader(["ar", "en"], gpu=False)

    @staticmethod
    def normalize(text):
        return re.sub(r"[^A-Z0-9\u0600-\u06FF]", "", text.upper()).strip()

    def read(self, plate_crop):
        if plate_crop is None or plate_crop.size == 0:
            return "", 0.0
        gray = cv2.cvtColor(plate_crop, cv2.COLOR_BGR2GRAY)
        gray = cv2.resize(gray, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
        gray = cv2.bilateralFilter(gray, 9, 75, 75)
        results = self.reader.readtext(gray, detail=1, paragraph=False)
        if not results:
            return "", 0.0
        results = sorted(results, key=lambda item: min(point[0] for point in item[0]))
        text = self.normalize("".join(item[1] for item in results))
        confidence = sum(float(item[2]) for item in results) / len(results)
        return text, confidence
