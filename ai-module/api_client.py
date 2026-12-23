import os
import requests


def notify_java_backend(plate):
    """Send a recognized plate to the secured Jakarta EE ANPR endpoint."""
    url = os.getenv(
        "JAVA_CHECKIN_URL",
        "http://127.0.0.1:8081/parkwise/api/anpr/plate-check",
    )
    token = os.getenv("PARKWISE_ANPR_TOKEN")
    if not token:
        return {"sent": False, "message": "PARKWISE_ANPR_TOKEN is not configured."}

    headers = {
        "X-Parkwise-Request": "1",
        "X-Parkwise-Token": token,
    }
    try:
        response = requests.post(
            url,
            json={"plateNumber": plate},
            headers=headers,
            timeout=8,
        )
        try:
            data = response.json()
        except ValueError:
            data = {"response": response.text}
        if not response.ok:
            return {
                "sent": False,
                "http_status": response.status_code,
                "data": data,
            }
        return {"sent": True, "http_status": response.status_code, "data": data}
    except requests.RequestException as exc:
        return {"sent": False, "error": str(exc)}

