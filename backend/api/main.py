"""Small authentication API for the habitat-monitoring web app.

Cloudflare Access handles the interactive sign-in. This service verifies the
Access JWT at the origin and derives roles from server-side email allowlists.
It deliberately has no password database and never trusts browser-supplied
identity or role fields.
"""
from __future__ import annotations

import os
import re
from functools import lru_cache
from typing import Any
from urllib.parse import urlparse

import jwt
from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from jwt import PyJWKClient


def _required_setting(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Authentication is not configured ({name}).",
        )
    return value


def _email_set(name: str) -> set[str]:
    return {
        address.strip().casefold()
        for address in os.environ.get(name, "").split(",")
        if address.strip()
    }


def _team_origin() -> str:
    team = _required_setting("CF_ACCESS_TEAM_DOMAIN")
    if "://" in team:
        parsed = urlparse(team)
        if parsed.scheme != "https" or not parsed.hostname or parsed.path not in ("", "/"):
            raise HTTPException(status_code=503, detail="Invalid Cloudflare Access team domain.")
        hostname = parsed.hostname
    else:
        hostname = team.rstrip("/")
    if not re.fullmatch(r"[A-Za-z0-9.-]+\.cloudflareaccess\.com", hostname):
        raise HTTPException(status_code=503, detail="Invalid Cloudflare Access team domain.")
    return f"https://{hostname}"


@lru_cache(maxsize=4)
def _jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True, timeout=5)


def _verify_access_token(token: str) -> dict[str, Any]:
    origin = _team_origin()
    audience = _required_setting("CF_ACCESS_AUD")
    jwks_url = f"{origin}/cdn-cgi/access/certs"
    try:
        signing_key = _jwks_client(jwks_url).get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=audience,
            issuer=origin,
            options={"require": ["exp", "iat", "iss", "aud"]},
        )
    except (jwt.PyJWTError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A valid Cloudflare Access session is required.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    return claims


def _identity_from_claims(claims: dict[str, Any]) -> dict[str, str]:
    email_value = claims.get("email")
    if not isinstance(email_value, str) or "@" not in email_value:
        raise HTTPException(status_code=401, detail="Access identity has no valid email claim.")
    email = email_value.strip().casefold()
    admins = _email_set("ADMIN_EMAILS")
    users = _email_set("USER_EMAILS")
    if email in admins:
        role = "admin"
    elif email in users:
        role = "user"
    else:
        raise HTTPException(status_code=403, detail="This account is not approved for the application.")

    claim_name = claims.get("name")
    name = claim_name.strip() if isinstance(claim_name, str) and claim_name.strip() else email
    return {"name": name, "role": role, "email": email}


async def require_identity(request: Request) -> dict[str, str]:
    token = request.headers.get("Cf-Access-Jwt-Assertion", "").strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A valid Cloudflare Access session is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _identity_from_claims(_verify_access_token(token))


app = FastAPI(title="Habitat Monitoring API", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/api/healthz")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/session")
async def session(identity: dict[str, str] = Depends(require_identity)) -> dict[str, str]:
    # Keep the browser contract small. The role is derived only after JWT
    # verification and a server-side allowlist lookup.
    return {"name": identity["name"], "role": identity["role"]}


@app.get("/api/login")
async def login() -> RedirectResponse:
    # Cloudflare Access performs sign-in at the edge before this route is
    # reached. This endpoint returns the user to the protected web application.
    target = _required_setting("APP_BASE_URL")
    parsed = urlparse(target)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(status_code=503, detail="Invalid application base URL.")
    return RedirectResponse(url=target, status_code=303)
