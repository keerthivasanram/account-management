import uuid
from typing import Dict, Any, Optional
from urllib.parse import urlencode, urlparse
from fastapi import APIRouter, Depends, Query, HTTPException, status
from fastapi.responses import RedirectResponse
from app.core.config import settings
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.models import Employee
from app.schemas.connection import (
    OAuthAuthorizeResponse, OAuthCallbackResponse,
    DisconnectRequest, ValidateConnectionRequest
)
from app.services.auth_service import get_current_employee
from app.services.meta_service import MetaIntegrationService

router = APIRouter(prefix="/integrations/instagram", tags=["Instagram Meta Integration"])

def safe_return_to(origin: Optional[str]) -> Optional[str]:
    """Only our own app origins may receive the user after Instagram (no open redirect)."""
    if not origin:
        return None
    p = urlparse(origin)
    clean = f"{p.scheme}://{p.netloc}"
    allowed = {o.rstrip("/") for o in settings.BACKEND_CORS_ORIGINS} | {settings.FRONTEND_URL.rstrip("/")}
    if clean in allowed:
        return clean
    if settings.ENVIRONMENT == "development" and p.scheme == "http" and p.hostname in ("localhost", "127.0.0.1"):
        return clean
    return None


@router.get("/authorize", response_model=OAuthAuthorizeResponse)
def get_oauth_authorization_url(
    account_id: uuid.UUID = Query(..., description="ID of the Instagram account to connect"),
    return_to: Optional[str] = Query(None, description="Origin of the app page that started the connection"),
    current_employee: Employee = Depends(get_current_employee),
    db: Session = Depends(get_db)
):
    """
    Generates a secure Meta OAuth authorization URL with a tamper-proof signed state token.
    Enforces authorization check that the employee owns or is assigned the account.
    """
    meta_service = MetaIntegrationService(db)
    result = meta_service.get_authorization_url(account_id, current_employee, safe_return_to(return_to))
    return OAuthAuthorizeResponse(
        authorization_url=result["authorization_url"],
        state=result["state"],
        account_id=account_id
    )

@router.get("/callback", response_model=OAuthCallbackResponse)
async def handle_oauth_callback(
    code: str = Query(..., description="Authorization code from Meta"),
    state: str = Query(..., description="State parameter from authorize request"),
    db: Session = Depends(get_db)
):
    """
    Handles Meta OAuth callback:
    1. Verifies signed state parameter & expiration.
    2. Exchanges code for short-lived token, then long-lived token.
    3. Retrieves Instagram Business Account ID.
    4. Encrypts token with Fernet before saving.
    5. Updates connection and verification status.
    """
    meta_service = MetaIntegrationService(db)
    result = await meta_service.handle_callback(code, state)
    return OAuthCallbackResponse(
        success=result["success"],
        message=result["message"],
        account_id=result["account_id"],
        username=result["username"],
        connection_status=result["connection_status"],
        instagram_user_id=result.get("instagram_user_id"),
        account_type=result.get("account_type"),
        permissions=result.get("permissions")
    )

@router.post("/disconnect")
async def disconnect_instagram_account(
    req: DisconnectRequest,
    current_employee: Employee = Depends(get_current_employee),
    db: Session = Depends(get_db)
):
    """Disconnects Instagram OAuth connection, removes token, and resets connection status."""
    meta_service = MetaIntegrationService(db)
    return await meta_service.disconnect(req.account_id, current_employee)

@router.post("/validate")
async def validate_instagram_connection(
    req: ValidateConnectionRequest,
    current_employee: Employee = Depends(get_current_employee),
    db: Session = Depends(get_db)
):
    """Tests the health and validity of the stored access token against Meta Graph API."""
    meta_service = MetaIntegrationService(db)
    return await meta_service.validate_connection(req.account_id, current_employee)


@router.get("/return", include_in_schema=False)
async def oauth_return(
    code: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    error: Optional[str] = Query(None),
    error_reason: Optional[str] = Query(None),
    error_description: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Where Instagram sends the browser back (the Redirect URI registered in the Meta app).
    Finishes the connection on the server, then returns the user to the app's /oauth/callback
    page with the result, so no token or code ever reaches the frontend."""
    meta_service = MetaIntegrationService(db)
    payload = meta_service.client.verify_state_signature(state or "") or {}
    target = (payload.get("return_to") or settings.FRONTEND_URL).rstrip("/") + "/oauth/callback?"
    if error or not code or not state:
        msg = error_description or error_reason or error or "Instagram did not return a sign-in code."
        if (error_reason or error) in ("user_denied", "access_denied"):
            msg = "The Instagram permission screen was cancelled."
        return RedirectResponse(target + urlencode({"error": "denied", "error_description": msg}), status_code=302)
    try:
        result = await meta_service.handle_callback(code, state)
    except HTTPException as e:
        return RedirectResponse(target + urlencode({"error": "failed", "error_description": str(e.detail)}), status_code=302)
    return RedirectResponse(target + urlencode({"result": "connected", "username": result["username"],
                                                "account_type": result.get("account_type") or ""}), status_code=302)
