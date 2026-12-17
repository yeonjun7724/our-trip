"""Session + invite tokens. Only SHA-256 hashes of tokens are stored in the DB."""
from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..errors import AppError
from ..models import MemberSession, TripMember

COOKIE = "ourtrip_session"


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    key = get_settings().session_secret.encode()
    return hmac.new(key, token.encode(), hashlib.sha256).hexdigest()


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def aware(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def start_session(db: Session, response: Response, member: TripMember) -> None:
    s = get_settings()
    token = new_token()
    db.add(MemberSession(member_id=member.id, token_hash=hash_token(token),
                         expires_at=utcnow() + timedelta(days=s.session_days)))
    response.set_cookie(
        COOKIE, token, max_age=s.session_days * 86400, httponly=True,
        secure=s.is_production, samesite="lax", path="/",
    )


def end_session(db: Session, request: Request, response: Response) -> None:
    token = request.cookies.get(COOKIE)
    if token:
        sess = db.scalar(select(MemberSession).where(MemberSession.token_hash == hash_token(token)))
        if sess:
            sess.revoked_at = utcnow()
    response.delete_cookie(COOKIE, path="/")


def shared_member(db: Session) -> TripMember:
    """The one traveller everyone acts as: the app has no login and no per-person identity.
    Existing data keeps working because the oldest member of the default trip is reused."""
    from ..api.trips import _default_trip  # late import: api.trips imports this module

    trip = _default_trip(db)
    if trip.members:
        return min(trip.members, key=lambda m: m.created_at)
    member = TripMember(trip_id=trip.id, nickname="우리", role="OWNER")
    db.add(member)
    db.commit()
    return member


def optional_member(request: Request, db: Session = Depends(get_db)) -> TripMember | None:
    token = request.cookies.get(COOKIE)
    if token:
        sess = db.scalar(select(MemberSession).where(MemberSession.token_hash == hash_token(token)))
        if sess and not sess.revoked_at and aware(sess.expires_at) >= utcnow():
            return sess.member
    # No login: without a valid session everyone is the shared traveller, unless an access code guards the app.
    if get_settings().access_code:
        return None
    return shared_member(db)


def current_member(member: TripMember | None = Depends(optional_member)) -> TripMember:
    if member is None:
        raise AppError(401, "AUTH_REQUIRED", "여행방에 참여한 뒤 이용할 수 있어요.")
    return member


def ensure_trip(member: TripMember, trip_id: str) -> None:
    if member.trip_id != trip_id:
        # Don't reveal whether the other trip exists.
        raise AppError(404, "TRIP_NOT_FOUND", "여행방을 찾을 수 없거나 접근 권한이 없어요.")
