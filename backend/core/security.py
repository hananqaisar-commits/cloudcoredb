import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash

from backend.database.connection import get_connection

password=PasswordHash.recommended()
bearer = HTTPBearer(auto_error=False)


def create_session(user_id: int) -> tuple[str, datetime]:
    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=12)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("sp_create_session", (user_id, token_hash, expires_at.replace(tzinfo=None)))
        connection.commit()
        return token, expires_at
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def resolve_session(token: str):
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.callproc("sp_get_session_user", (token_hash,))
        for result in cursor.stored_results():
            row = result.fetchone()
            result.close()
            return row
        return None
    finally:
        if cursor:
            cursor.close()
        connection.close()


def revoke_session(token: str) -> None:
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("sp_delete_session", (token_hash,))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Sign in to continue")
    user = resolve_session(credentials.credentials)
    if not user:
        raise HTTPException(status_code=401, detail="Session is invalid or expired")
    return user


def require_admin(user=Depends(get_current_user)):
    if not user["is_admin"]:
        raise HTTPException(status_code=403, detail="Administrator access is required")
    return user


def password_hash(passwd:str)->str:
    return password.hash(passwd)

def password_matches(passwd:str, hashed_password:str)->bool:
    return password.verify(passwd, hashed_password)
