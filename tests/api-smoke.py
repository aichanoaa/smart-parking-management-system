"""Optional real HTTP smoke test for a LOCAL TEST Parkwise deployment.
Creates a new test user, vehicle, and cancelled reservation. Leaves records.
No real payment or privileged admin action is made.
"""
import datetime as dt
import http.cookiejar
import json
import secrets
import urllib.error
import urllib.parse
import urllib.request
import uuid

BASE = "http://127.0.0.1:8081/parkwise/api"
ORIGIN = "http://127.0.0.1:5500"
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

def call(path, method="GET", payload=None, expect=200):
    headers = {"Accept": "application/json", "Origin": ORIGIN}
    if method != "GET":
        headers["X-Parkwise-Request"] = "1"
    body = None
    if payload is not None:
        body = json.dumps(payload).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=body, headers=headers, method=method)
    try:
        with opener.open(req, timeout=20) as res:
            status, raw = res.status, res.read()
    except urllib.error.HTTPError as exc:
        status, raw = exc.code, exc.read()
    assert status == expect, f"{method} {path}: expected {expect}, got {status} {raw[:300]!r}"
    return json.loads(raw) if raw else None

def test():
    print("This test creates a new TEST account, vehicle and cancelled reservation.")
    if input("Use a LOCAL TEST database. Type TEST to continue: ").strip() != "TEST":
        print("Cancelled.")
        return
    token = uuid.uuid4().hex[:12]
    email = f"parkwise-test-{token}@example.test"
    password = secrets.token_urlsafe(24)
    call("/vehicles", expect=401)
    areas = call("/areas")
    assert areas, "No parking areas"
    created = call("/auth/register", "POST", {"name":f"API test {token}", "email":email, "password":password}, 201)
    assert created["role"] == "USER"
    assert call("/auth/me")["id"] == created["id"]
    call("/admin/users", expect=403)
    date = (dt.date.today() + dt.timedelta(days=2)).isoformat()
    start, end = date+"T10:00", date+"T11:00"
    slots = call("/spots?"+urllib.parse.urlencode({"startAt":start,"endAt":end}))
    spot = next((s for s in slots if s["status"] == "Available"), None)
    assert spot, "No available spaces for test slot"
    vehicle = call("/vehicles","POST",{"name":"API test vehicle","plate":"PW"+token[:8].upper(),"color":"Blue","category":spot["category"]},201)
    booking = {"spotId":spot["id"],"vehicleId":vehicle["id"],"startAt":start,"endAt":end}
    reservation = call("/reservations","POST",booking,201)
    assert reservation["status"] == "Upcoming"
    call("/reservations","POST",booking,409)
    assert any(r["id"]==reservation["id"] for r in call("/reservations"))
    cancelled = call(f"/reservations/{reservation['id']}/cancel","POST",{})
    assert cancelled["status"] == "Cancelled"
    call("/payments")
    call("/auth/logout","POST",{},204)
    call("/auth/me",expect=401)
    call("/auth/login","POST",{"email":email,"password":password})
    call("/auth/logout","POST",{},204)
    print(f"PASS: live API smoke checks. Test email: {email}. Reservation {reservation['id']} is cancelled; records remain.")

if __name__ == "__main__":
    test()
