"""
Meta (Instagram) app credentials, managed by the super admin in the control panel.

Stored in `org_settings` under one key with the app secret encrypted (Fernet, same key as the
Instagram access tokens). When nothing is stored, the META_* environment variables are used.
With neither, the integration runs in simulation mode (no calls to Meta).
"""
import re
from dataclasses import dataclass
from typing import Any, Dict, Optional
from urllib.parse import urlparse

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import OrgSetting
from app.repositories.audit_repo import AuditRepository
from app.security.crypto import decrypt_token, encrypt_token

KEY = "integration.meta"
RETURN_PATH = "/api/v1/integrations/instagram/return"
DEFAULT_VERSION = "v23.0"


@dataclass
class MetaConfig:
    app_id: str = ""
    app_secret: str = ""
    redirect_uri: str = ""
    api_version: str = DEFAULT_VERSION
    source: str = "none"          # "control_panel" | "environment" | "none"
    public_base_url: str = ""

    @property
    def configured(self) -> bool:
        return bool(self.app_id and self.app_secret and not self.app_id.startswith("mock"))


def _env_config() -> MetaConfig:
    cfg = MetaConfig(app_id=settings.META_APP_ID or "", app_secret=settings.META_APP_SECRET or "",
                     redirect_uri=settings.META_REDIRECT_URI or "", api_version=settings.META_API_VERSION or DEFAULT_VERSION)
    cfg.source = "environment" if cfg.configured else "none"
    return cfg


def load_meta_config(db: Optional[Session]) -> MetaConfig:
    """The credentials in effect: control panel first, then environment, else simulation."""
    row = db.get(OrgSetting, KEY) if db is not None else None
    v = (row.value or {}) if row is not None else {}
    if v.get("app_id") and v.get("app_secret_enc"):
        try:
            secret = decrypt_token(v["app_secret_enc"])
        except Exception:
            secret = ""
        base = (v.get("public_base_url") or "").rstrip("/")
        return MetaConfig(app_id=v["app_id"], app_secret=secret, redirect_uri=base + RETURN_PATH,
                          api_version=v.get("api_version") or DEFAULT_VERSION, source="control_panel",
                          public_base_url=base)
    return _env_config()


def _clean_base_url(u: str) -> str:
    u = (u or "").strip().rstrip("/")
    p = urlparse(u)
    if p.scheme != "https" or not p.netloc or p.path or p.query:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Public address must be an https:// address with no path, e.g. https://abc123.ngrok-free.app")
    return u


class MetaConfigService:
    def __init__(self, db: Session):
        self.db = db

    def describe(self) -> Dict[str, Any]:
        """What the control panel shows. Never returns the secret, only whether one is saved."""
        cfg = load_meta_config(self.db)
        row = self.db.get(OrgSetting, KEY)
        v = (row.value or {}) if row is not None else {}
        return {
            "mode": "live" if cfg.configured else "simulation",
            "source": cfg.source,
            "app_id": v.get("app_id") or (cfg.app_id if cfg.source == "environment" else ""),
            "secret_saved": bool(v.get("app_secret_enc")) or cfg.source == "environment",
            "secret_hint": v.get("secret_hint") or "",
            "public_base_url": v.get("public_base_url") or "",
            "api_version": v.get("api_version") or cfg.api_version,
            "redirect_uri": cfg.redirect_uri if cfg.configured else
                            ((v.get("public_base_url") or "").rstrip("/") + RETURN_PATH if v.get("public_base_url") else ""),
            "scopes": ["instagram_business_basic", "instagram_business_content_publish"],
            "updated_at": row.updated_at.isoformat() if row is not None and row.updated_at else None,
            "updated_by": row.updater.full_name if row is not None and row.updater else None,
        }

    def save(self, data: Dict[str, Any], actor) -> Dict[str, Any]:
        row = self.db.get(OrgSetting, KEY)
        current = dict((row.value or {}) if row is not None else {})
        app_id = str(data.get("app_id") or current.get("app_id") or "").strip()
        if not re.fullmatch(r"\d{6,20}", app_id):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Instagram App ID is a number (6 to 20 digits).")
        secret = (data.get("app_secret") or "").strip()
        if secret:
            if not re.fullmatch(r"[A-Za-z0-9]{16,64}", secret):
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Instagram App Secret looks wrong (16 to 64 letters and digits).")
            current["app_secret_enc"] = encrypt_token(secret)
            current["secret_hint"] = "…" + secret[-4:]
        elif not current.get("app_secret_enc"):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Instagram App Secret is required.")
        current["app_id"] = app_id
        current["public_base_url"] = _clean_base_url(data.get("public_base_url") or current.get("public_base_url") or "")
        version = (data.get("api_version") or current.get("api_version") or DEFAULT_VERSION).strip()
        if not re.fullmatch(r"v\d{1,2}\.0", version):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="API version looks like v23.0")
        current["api_version"] = version
        if row is None:
            self.db.add(OrgSetting(key=KEY, value=current, updated_by=actor.id))
        else:
            row.value = current
            row.updated_by = actor.id
        self.db.commit()
        AuditRepository(self.db).log(
            action="meta_app_configured", entity_type="org_settings", actor_id=actor.id,
            metadata={"app_id": app_id, "public_base_url": current["public_base_url"],
                      "api_version": version, "secret_changed": bool(secret)},
        )
        return self.describe()

    def clear(self, actor) -> Dict[str, Any]:
        row = self.db.get(OrgSetting, KEY)
        if row is not None:
            self.db.delete(row)
            self.db.commit()
            AuditRepository(self.db).log(action="meta_app_removed", entity_type="org_settings", actor_id=actor.id, metadata={})
        return self.describe()
