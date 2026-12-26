"""Firebase Admin SDK initialization and ID token verification."""

import json
import os
from functools import lru_cache
from typing import Any, Dict

import firebase_admin
from fastapi import HTTPException, status
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials

from app.config import get_settings


@lru_cache(maxsize=1)
def _get_firebase_app() -> firebase_admin.App:
    """Initialize and return the singleton Firebase Admin App."""
    try:
        return firebase_admin.get_app()
    except ValueError:
        pass

    settings = get_settings()
    sa_json = (settings.firebase_service_account_json or "").strip()
    sa_path = (settings.firebase_service_account_path or "").strip()
    project_id = (settings.firebase_project_id or "").strip()

    if sa_json:
        try:
            cred_dict = json.loads(sa_json)
            cred = credentials.Certificate(cred_dict)
            return firebase_admin.initialize_app(cred)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Invalid Firebase service account JSON configuration.",
            ) from exc

    if sa_path:
        if not os.path.exists(sa_path):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase service account file not found on server.",
            )
        cred = credentials.Certificate(sa_path)
        return firebase_admin.initialize_app(cred)

    if project_id:
        return firebase_admin.initialize_app(options={"projectId": project_id})

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=(
            "Firebase authentication is not configured on the server. "
            "Set FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_JSON, or FIREBASE_PROJECT_ID."
        ),
    )


def verify_firebase_id_token(id_token: str) -> Dict[str, Any]:
    """
    Verify a Firebase ID token using Firebase Admin SDK.
    Returns the decoded claims dictionary containing `uid`, `phone_number`, etc.
    """
    if not id_token or not id_token.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Firebase ID token is required.",
        )

    app = _get_firebase_app()
    try:
        decoded = firebase_auth.verify_id_token(
            id_token.strip(),
            app=app,
            check_revoked=True,
        )
        return decoded
    except firebase_auth.ExpiredIdTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase session expired. Please verify OTP again.",
        ) from exc
    except firebase_auth.RevokedIdTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase session has been revoked. Please sign in again.",
        ) from exc
    except firebase_auth.InvalidIdTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Firebase ID token.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to verify Firebase authentication token.",
        ) from exc
