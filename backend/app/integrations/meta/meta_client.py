import hmac
import hashlib
import time
import json
import base64
import secrets
from typing import Dict, Any, Optional, Tuple
from datetime import datetime, timedelta, timezone
import asyncio
from urllib.parse import urlencode

import httpx
from app.core.config import settings

SCOPES = ["instagram_business_basic", "instagram_business_content_publish"]

class MetaIntegrationClient:
    """Instagram API with Instagram Login (no Facebook Page needed).

    Credentials come from the control panel (MetaConfig) or the environment. Without them every
    call is simulated so the app and the tests work offline.
    """

    def __init__(self, config=None):
        if config is None:
            from app.services.meta_config_service import load_meta_config
            config = load_meta_config(None)
        self.config = config
        self.app_id = config.app_id
        self.app_secret = config.app_secret
        self.redirect_uri = config.redirect_uri
        self.version = config.api_version
        self.graph_url = f"https://graph.facebook.com/{self.version}"
        self.ig_graph_url = f"https://graph.instagram.com/{self.version}"

    def is_configured(self) -> bool:
        """Returns True if Meta App credentials are fully configured."""
        return bool(self.app_id and self.app_secret and not self.app_id.startswith("mock"))

    def generate_state_token(self, account_id: str, employee_id: str, return_to: Optional[str] = None) -> str:
        """
        Generates a secure, cryptographically random, signed state token containing:
        - account_id
        - employee_id
        - timestamp
        - nonce
        - HMAC signature
        """
        nonce = secrets.token_hex(16)
        timestamp = int(time.time())
        exp = timestamp + 900  # 15 minutes validity
        payload = {
            "account_id": str(account_id),
            "employee_id": str(employee_id),
            "iat": timestamp,
            "exp": exp,
            "nonce": nonce
        }
        if return_to:
            payload["return_to"] = return_to  # signed, so the redirect target can't be swapped
        raw_json = json.dumps(payload, separators=(",", ":"))
        encoded_data = base64.urlsafe_b64encode(raw_json.encode("utf-8")).decode("utf-8")
        
        # Sign with app_secret or encryption key
        secret = (self.app_secret or settings.TOKEN_ENCRYPTION_KEY).encode("utf-8")
        sig = hmac.new(secret, encoded_data.encode("utf-8"), hashlib.sha256).hexdigest()
        
        return f"{encoded_data}.{sig}"

    def verify_state_signature(self, state: str) -> Optional[Dict[str, Any]]:
        """
        Verifies the HMAC signature and expiration timestamp of the state parameter.
        Returns the decoded payload dict if valid, or None.
        """
        try:
            parts = state.split(".")
            if len(parts) != 2:
                return None
            encoded_data, sig = parts
            secret = (self.app_secret or settings.TOKEN_ENCRYPTION_KEY).encode("utf-8")
            expected_sig = hmac.new(secret, encoded_data.encode("utf-8"), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(sig, expected_sig):
                return None

            raw_json = base64.urlsafe_b64decode(encoded_data.encode("utf-8")).decode("utf-8")
            payload = json.loads(raw_json)
            if payload.get("exp", 0) < time.time():
                return None
            return payload
        except Exception:
            return None

    def get_authorization_url(self, account_id: str, employee_id: str, state_token: str) -> str:
        """Instagram Business Login authorization URL (scopes: basic + content publish).
        In simulation mode it points straight back at the redirect URI with a simulated code."""
        if not self.is_configured():
            # Same round trip as the real one, through our own return endpoint (relative, so it
            # works on whatever address the app is opened at)
            return "/api/v1/integrations/instagram/return?" + urlencode(
                {"code": f"simulated_meta_code_{account_id}", "state": state_token})
        return "https://www.instagram.com/oauth/authorize?" + urlencode({
            "client_id": self.app_id,
            "redirect_uri": self.redirect_uri,
            "response_type": "code",
            "scope": ",".join(SCOPES),
            "state": state_token,
            "enable_fb_login": "0",
            "force_reauth": "true",
        })

    async def exchange_code_for_token(self, code: str, expected_username: Optional[str] = None) -> Dict[str, Any]:
        """
        Exchanges the authorization code for a long-lived access token and retrieves Instagram account identity.
        Never associates a token solely based on client-provided username; relies on Meta-returned identity.
        """
        code = (code or "").split("#")[0]  # Instagram appends "#_" to the code
        # Simulation Mode / Mock Code Handling for testing all edge cases
        # (never once real credentials are set: a "simulated_" code must not connect a live account)
        if not self.is_configured():
            if "invalid" in code:
                raise ValueError("Meta OAuth code invalid or expired.")
            
            # Simulate different account types based on code keywords
            account_type = "BUSINESS"
            if "personal" in code:
                account_type = "PERSONAL"
            elif "creator" in code:
                account_type = "CREATOR"

            # Simulate account identity mismatch if requested in code
            if "mismatch" in code:
                simulated_username = "wrong_authorized_user"
                simulated_id = "ig_uid_9999999999"
            else:
                simulated_username = expected_username or "brand_official"
                simulated_id = f"ig_uid_{hashlib.sha256((simulated_username + code).encode()).hexdigest()[:12]}"

            token_suffix = ""
            if "expired" in code:
                token_suffix = "_expired"
            elif "revoked" in code:
                token_suffix = "_revoked"

            return {
                "access_token": f"mock_meta_access_token_{hashlib.md5(code.encode()).hexdigest()}{token_suffix}",
                "expires_in": 5184000,  # 60 days standard
                "token_type": "bearer",
                "instagram_user_id": simulated_id,
                "instagram_username": simulated_username,
                "account_type": account_type,
                "permissions": ["instagram_business_basic", "instagram_business_content_publish"]
            }

        async with httpx.AsyncClient(timeout=20.0) as client:
            # 1. Code -> short-lived Instagram user token
            resp = await client.post("https://api.instagram.com/oauth/access_token", data={
                "client_id": self.app_id,
                "client_secret": self.app_secret,
                "grant_type": "authorization_code",
                "redirect_uri": self.redirect_uri,
                "code": code,
            })
            if resp.status_code != 200:
                raise ValueError(_meta_error(resp, "Instagram did not accept the sign-in code"))
            data = resp.json()
            if isinstance(data.get("data"), list) and data["data"]:
                data = data["data"][0]
            short_token = data.get("access_token")
            perms = data.get("permissions") or []
            if isinstance(perms, str):
                perms = [x.strip() for x in perms.split(",") if x.strip()]

            # 2. Short-lived -> long-lived (60 days)
            access_token, expires_in = short_token, 3600
            ll = await client.get("https://graph.instagram.com/access_token", params={
                "grant_type": "ig_exchange_token", "client_secret": self.app_secret, "access_token": short_token,
            })
            if ll.status_code == 200:
                access_token = ll.json().get("access_token", short_token)
                expires_in = ll.json().get("expires_in", 5184000)

            # 3. Who authorized? (identity always comes from Meta, never from the client)
            me = await client.get(f"{self.ig_graph_url}/me", params={
                "fields": "user_id,username,account_type", "access_token": access_token,
            })
            if me.status_code != 200:
                raise ValueError(_meta_error(me, "Could not read the Instagram account"))
            m = me.json()
            meta_type = (m.get("account_type") or "").upper()
            if meta_type == "BUSINESS":
                account_type = "BUSINESS"
            elif "CREATOR" in meta_type:
                account_type = "CREATOR"
            else:
                account_type = "PERSONAL"
            return {
                "access_token": access_token,
                "expires_in": expires_in,
                "instagram_user_id": str(m.get("user_id") or m.get("id") or data.get("user_id") or ""),
                "instagram_username": m.get("username"),
                "account_type": account_type,
                "permissions": perms,
            }

    async def validate_token(self, decrypted_token: str) -> Tuple[bool, str, str]:
        """Checks a stored token by reading the account it belongs to.
        Returns: (is_valid, connection_status, message)"""
        if not self.is_configured() or decrypted_token.startswith("mock_"):
            if "_expired" in decrypted_token:
                return False, "TOKEN_EXPIRED", "Instagram access token has expired."
            elif "_revoked" in decrypted_token:
                return False, "ACCESS_REVOKED", "User has revoked application access on Meta/Instagram."
            elif "_reauth" in decrypted_token:
                return False, "REAUTHORIZATION_REQUIRED", "Permissions changed or reauthorization required."
            return True, "CONNECTED", "Token is active and valid."

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{self.ig_graph_url}/me", params={"fields": "user_id,username", "access_token": decrypted_token})
        if resp.status_code == 200:
            return True, "CONNECTED", "Token is active and valid."
        try:
            err = resp.json().get("error") or {}
        except Exception:
            err = {}
        sub = err.get("error_subcode")
        if sub == 463:
            return False, "TOKEN_EXPIRED", "Instagram access token has expired. Please reconnect."
        if sub == 458:
            return False, "ACCESS_REVOKED", "Instagram access was removed by the account owner."
        if err.get("code") == 190:
            return False, "REAUTHORIZATION_REQUIRED", "Instagram needs the account to be connected again."
        return False, "CONNECTION_FAILED", err.get("message", "Token is invalid.")

    # ------------------------------------------------------------------ publishing
    async def publish(self, access_token: str, ig_user_id: str, media_type: str, media_url: str,
                      caption: str, is_video: bool) -> Dict[str, Any]:
        """Publishes one post: create a media container, wait until Instagram has processed it,
        then publish. Returns {"media_id", "permalink", "simulated"}. Raises ValueError with Meta's message."""
        media_type = (media_type or "IMAGE").upper()
        if media_type == "CAROUSEL":
            raise ValueError("Carousel posts need several media files; publishing carousels isn't supported yet.")
        if not self.is_configured() or access_token.startswith("mock_"):
            text = (caption or "").lower()
            if "simulate" in text and "fail" in text:
                raise ValueError("Simulated Instagram error: media could not be fetched.")
            mid = "sim_" + hashlib.sha256((media_url + (caption or "")).encode()).hexdigest()[:15]
            return {"media_id": mid, "permalink": None, "simulated": True}

        params: Dict[str, Any] = {"access_token": access_token}
        if media_type == "STORY":
            params["media_type"] = "STORIES"
            params["video_url" if is_video else "image_url"] = media_url
        elif media_type == "REELS" or is_video:
            params.update(media_type="REELS", video_url=media_url, caption=caption or "")
        else:
            params.update(image_url=media_url, caption=caption or "")

        base = f"{self.ig_graph_url}/{ig_user_id}"
        async with httpx.AsyncClient(timeout=60.0) as client:
            c = await client.post(f"{base}/media", data=params)
            if c.status_code != 200:
                raise ValueError(_meta_error(c, "Instagram refused the media"))
            container = c.json().get("id")
            # Videos (and sometimes images) are processed asynchronously: wait for FINISHED
            for _ in range(60 if (is_video or media_type == "REELS") else 15):
                st = await client.get(f"{self.ig_graph_url}/{container}",
                                      params={"fields": "status_code,status", "access_token": access_token})
                code = (st.json().get("status_code") if st.status_code == 200 else None) or ""
                if code == "FINISHED":
                    break
                if code in ("ERROR", "EXPIRED"):
                    raise ValueError(f"Instagram could not process the media: {st.json().get('status') or code}")
                await asyncio.sleep(3)
            pub = await client.post(f"{base}/media_publish", data={"creation_id": container, "access_token": access_token})
            if pub.status_code != 200:
                raise ValueError(_meta_error(pub, "Instagram did not publish the post"))
            media_id = pub.json().get("id")
            permalink = None
            pl = await client.get(f"{self.ig_graph_url}/{media_id}", params={"fields": "permalink", "access_token": access_token})
            if pl.status_code == 200:
                permalink = pl.json().get("permalink")
            return {"media_id": media_id, "permalink": permalink, "simulated": False}


def _meta_error(resp, prefix: str) -> str:
    try:
        body = resp.json()
        err = body.get("error") if isinstance(body.get("error"), dict) else {}
        msg = err.get("error_user_msg") or err.get("message") or body.get("error_message") or resp.text
    except Exception:
        msg = resp.text
    return f"{prefix}: {str(msg)[:300]}"
