"""Phase 5: super admin console, org policy enforcement, audit search, break-glass."""
import uuid

import jwt
import pytest

from app.core.config import settings
from tests.test_rbac_lifecycle import login, org  # noqa: F401


def test_console_is_super_admin_only(client, org):
    for email in ("admin@company.internal", "manager1@company.internal", "employee1@company.internal"):
        h = login(client, email)
        assert client.get("/api/v1/super-admin/overview", headers=h).status_code == 403
        assert client.put("/api/v1/super-admin/settings", json={"require_mfa": True}, headers=h).status_code == 403
        assert client.post("/api/v1/super-admin/sessions/revoke-all", headers=h).status_code == 403


def test_overview_lists_admins_and_warnings(client, org):
    ov = client.get("/api/v1/super-admin/overview", headers=login(client, "founder@company.internal")).json()
    emails = {a["email"] for a in ov["admins"]}
    assert {"founder@company.internal", "admin@company.internal"} <= emails
    assert any("Development login" in w["text"] for w in ov["warnings"])


def test_settings_validation_and_audit(client, org):
    h = login(client, "founder@company.internal")
    assert client.put("/api/v1/super-admin/settings", json={"bogus": 1}, headers=h).status_code == 400
    assert client.put("/api/v1/super-admin/settings", json={"account_target_max": "lots"}, headers=h).status_code == 400
    assert client.put("/api/v1/super-admin/settings", json={"account_target_min": 70, "account_target_max": 60}, headers=h).status_code == 400
    r = client.put("/api/v1/super-admin/settings", json={"account_target_min": 40, "account_target_max": 45,
                                                         "leave_allowance_days": {"CASUAL": 2}}, headers=h)
    assert r.status_code == 200
    values = {s["key"]: s["value"] for s in r.json()}
    assert values["account_target_max"] == 45 and values["leave_allowance_days"]["CASUAL"] == 2

    # new targets flow into the admin overview & leave balance
    ov = client.get("/api/v1/admin/overview", headers=login(client, "admin@company.internal")).json()
    assert ov["workload"]["target_max"] == 45
    bal = client.get("/api/v1/attendance/leave-balance", headers=login(client, "employee1@company.internal")).json()
    assert next(b for b in bal["balances"] if b["leave_type"] == "CASUAL")["allowance"] == 2

    audit = client.get("/api/v1/super-admin/audit?action=org_settings", headers=h).json()
    assert audit["total"] == 1 and audit["items"][0]["metadata"]["changes"]["account_target_max"]["to"] == 45


def test_require_mfa_policy(client, org, monkeypatch):
    h = login(client, "founder@company.internal")
    client.put("/api/v1/super-admin/settings", json={"require_mfa": True}, headers=h)
    # dev-login sessions are no longer accepted...
    assert client.get("/api/v1/auth/me", headers=login(client, "employee1@company.internal")).status_code == 401
    # ...Supabase password-only sessions are rejected, aal2 sessions accepted
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", "sb-secret")
    emp = org["employee"]
    aal1 = jwt.encode({"sub": str(emp.auth_user_id), "email": emp.email, "aal": "aal1"}, "sb-secret", algorithm="HS256")
    aal2 = jwt.encode({"sub": str(emp.auth_user_id), "email": emp.email, "aal": "aal2"}, "sb-secret", algorithm="HS256")
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {aal1}"}).status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {aal2}"}).status_code == 200
    # ...and the email-code flow still works
    ch = client.post("/api/v1/auth/mfa/challenge", json={"email": emp.email}).json()
    code = ch["hint"].split(":")[-1].strip()
    tok = client.post("/api/v1/auth/mfa/verify", json={"email": emp.email, "challenge_id": ch["challenge_id"], "code": code}).json()["access_token"]
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 200


def test_session_ttl_setting_applies(client, org):
    h = login(client, "founder@company.internal")
    client.put("/api/v1/super-admin/settings", json={"session_ttl_minutes": 30}, headers=h)
    tok = client.post("/api/v1/auth/dev-login", json={"email": "employee1@company.internal"}).json()["access_token"]
    claims = jwt.decode(tok, options={"verify_signature": False})
    assert claims["exp"] - claims["iat"] == 30 * 60


def test_health(client, org):
    r = client.get("/api/v1/super-admin/health", headers=login(client, "founder@company.internal"))
    assert r.status_code == 200
    body = r.json()
    assert body["database"]["ok"] is True
    head = body["database"]["migration_head"]
    assert isinstance(head, str) and head[:3].isdigit()  # single linear head, e.g. "007_..."


def test_revoke_all_sessions_spares_caller(client, org):
    founder = login(client, "founder@company.internal")
    emp = login(client, "employee1@company.internal")
    adm = login(client, "admin@company.internal")
    r = client.post("/api/v1/super-admin/sessions/revoke-all", headers=founder)
    assert r.status_code == 200 and r.json()["employees_affected"] >= 3
    assert client.get("/api/v1/auth/me", headers=emp).status_code == 401
    assert client.get("/api/v1/auth/me", headers=adm).status_code == 401
    assert client.get("/api/v1/auth/me", headers=founder).status_code == 200


def test_admin_can_search_audit_but_not_change_settings(client, org):
    h = login(client, "admin@company.internal")
    assert client.get("/api/v1/super-admin/audit", headers=h).status_code == 200
    assert client.get("/api/v1/super-admin/settings", headers=h).status_code == 403


# ----------------------------------------------------------------- control panel additions

def test_overview_pulse_waiting_and_power_holders(client, org, db_session):
    import uuid as _uuid
    from app.models.models import Employee, LeaveRequest
    from datetime import date as _date, timedelta as _td
    db_session.add(Employee(id=_uuid.uuid4(), auth_user_id=_uuid.uuid4(), employee_code="EMP-9300", full_name="Senior HR Person",
                            email="shr@company.internal", role="hr_senior", is_active=True, status="ACTIVE"))
    db_session.add(LeaveRequest(id=_uuid.uuid4(), employee_id=org["employee"].id, leave_type="SICK", status="PENDING",
                                start_date=_date.today() + _td(days=3), end_date=_date.today() + _td(days=3), reason="Checkup"))
    db_session.commit()
    from tests.test_rbac_lifecycle import login as _login
    ov = client.get("/api/v1/super-admin/overview", headers=_login(client, "founder@company.internal")).json()
    assert "Senior HR Person" in [a["full_name"] for a in ov["admins"]]
    assert set(ov["pulse"]) == {"people", "accounts", "publishing", "support", "payroll"}
    assert ov["pulse"]["people"]["active"] >= 4
    leave = next(w for w in ov["waiting"] if w["kind"] == "leave")
    assert leave["count"] == 1 and leave["link"] == "/hr"


def test_settings_are_grouped_with_labels(client, org):
    from tests.test_rbac_lifecycle import login as _login
    items = client.get("/api/v1/super-admin/settings", headers=_login(client, "founder@company.internal")).json()
    sections = [i["section"] for i in items]
    assert sections[0] == "Company" and "Attendance" in sections and "Security" in sections
    shift = next(i for i in items if i["key"] == "shift_hours")
    assert shift["label"] == "Full day" and shift["unit"] == "hours"
