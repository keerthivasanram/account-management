"""Meta app set up from the control panel: secret handling, live sign-in URL, redirect safety, publishing."""
from urllib.parse import parse_qs, urlparse

from app.integrations.meta.meta_client import MetaIntegrationClient
from app.services.meta_config_service import MetaConfig
from tests.test_rbac_lifecycle import login, org  # noqa: F401

URL = "/api/v1/super-admin/integrations/meta"
GOOD = {"app_id": "1234567890123456", "app_secret": "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6",
        "public_base_url": "https://abc123.ngrok-free.app"}


def test_only_super_admin_and_secret_never_returned(client, org):
    assert client.get(URL, headers=login(client, "admin@company.internal")).status_code == 403
    assert client.put(URL, json=GOOD, headers=login(client, "admin@company.internal")).status_code == 403
    h = login(client, "founder@company.internal")
    assert client.get(URL, headers=h).json()["mode"] == "simulation"

    r = client.put(URL, json=GOOD, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["mode"] == "live" and body["source"] == "control_panel"
    assert body["redirect_uri"] == "https://abc123.ngrok-free.app/api/v1/integrations/instagram/return"
    assert body["secret_saved"] and body["secret_hint"] == "…c5d6"
    assert GOOD["app_secret"] not in r.text and GOOD["app_secret"] not in client.get(URL, headers=h).text

    # keep the saved secret when the field is left empty; validation on the rest
    assert client.put(URL, json={"app_id": GOOD["app_id"], "public_base_url": "https://new.ngrok-free.app"}, headers=h).json()["secret_saved"]
    assert client.put(URL, json={**GOOD, "public_base_url": "http://insecure.example"}, headers=h).status_code == 400
    assert client.put(URL, json={**GOOD, "app_id": "abc"}, headers=h).status_code == 400

    # it is a privileged change on the control panel
    ov = client.get("/api/v1/super-admin/overview", headers=h).json()
    assert any(e["action"] == "meta_app_configured" for e in ov["privileged_events"])
    assert client.delete(URL, headers=h).json()["mode"] == "simulation"


def test_live_authorize_url_uses_instagram_login(client, org):
    h = login(client, "founder@company.internal")
    client.put(URL, json=GOOD, headers=h)
    emp = login(client, "employee1@company.internal")
    acc = client.post("/api/v1/accounts", json={"username": "live_brand", "profile_url": "https://www.instagram.com/live_brand", "display_name": "Live", "account_created_date": "2024-02-01"}, headers=emp)
    assert acc.status_code in (200, 201), acc.text
    r = client.get(f"/api/v1/integrations/instagram/authorize?account_id={acc.json()['id']}&return_to=https://evil.example", headers=emp)
    u = urlparse(r.json()["authorization_url"])
    q = parse_qs(u.query)
    assert u.netloc == "www.instagram.com" and u.path == "/oauth/authorize"
    assert q["client_id"] == [GOOD["app_id"]]
    assert q["redirect_uri"] == ["https://abc123.ngrok-free.app/api/v1/integrations/instagram/return"]
    assert q["scope"] == ["instagram_business_basic,instagram_business_content_publish"]

    # a fake "simulated_" code must not connect anything once Meta is live; and the foreign
    # return_to was dropped, so the user lands on the app's own address
    ret = client.get("/api/v1/integrations/instagram/return", params={"code": "simulated_x", "state": r.json()["state"]},
                     follow_redirects=False)
    assert ret.status_code == 302
    assert "evil.example" not in ret.headers["location"] and "error=failed" in ret.headers["location"]


def test_return_handles_cancel(client, org):
    r = client.get("/api/v1/integrations/instagram/return", params={"error": "access_denied", "error_reason": "user_denied"},
                   follow_redirects=False)
    assert r.status_code == 302 and "error=denied" in r.headers["location"]


def test_simulated_publish_failure_message():
    import asyncio
    c = MetaIntegrationClient(MetaConfig())
    try:
        asyncio.run(c.publish("mock_t", "1", "IMAGE", "https://x/y.jpg", "please simulate fail", False))
        assert False, "should fail"
    except ValueError as e:
        assert "Simulated" in str(e)
    ok = asyncio.run(c.publish("mock_t", "1", "IMAGE", "https://x/y.jpg", "hello", False))
    assert ok["simulated"] and ok["media_id"].startswith("sim_")
    try:
        asyncio.run(c.publish("mock_t", "1", "CAROUSEL", "https://x/y.jpg", "hello", False))
        assert False, "carousel should be refused"
    except ValueError as e:
        assert "Carousel" in str(e)
