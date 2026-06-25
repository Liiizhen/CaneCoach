"""Session controller - Epic E2 live session and capture foundation."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.services import access_control_service, session_service

router = APIRouter(prefix="/api/sessions", tags=["sessions"])

TASK_TYPES = {"hand", "sweep"}


class CreateSessionRequest(BaseModel):
    task_type: str
    # Kept optional so old frontend/mock clients do not explode, but ignored on
    # purpose. The authenticated token is the source of truth for ownership.
    owner_id: int | None = None


@router.post("", status_code=201)
def create_session(
    body: CreateSessionRequest,
    user: dict = Depends(access_control_service.require_role("trainee")),
):
    if body.task_type not in TASK_TYPES:
        raise HTTPException(status_code=400, detail="task_type must be 'hand' or 'sweep'")
    # Do not trust a browser-supplied owner_id. People can edit requests.
    return session_service.create_session(user["id"], body.task_type)


@router.get("")
def list_sessions(user: dict = Depends(access_control_service.get_current_user)):
    return session_service.list_sessions_for_user(user)


@router.get("/{session_id}")
def get_session(
    session_id: int,
    user: dict = Depends(access_control_service.get_current_user),
):
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    access_control_service.require_session_access(user, session)
    return session


@router.post("/{session_id}/stream/start")
def start_stream(
    session_id: int,
    user: dict = Depends(access_control_service.get_current_user),
):
    # Sprint 1 only marks the backend contract. Real WebRTC signalling/CV frame
    # ingestion gets wired onto this route in the next slice.
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    access_control_service.require_session_access(user, session, "stream_start")
    return session_service.start_stream(session_id)


@router.post("/{session_id}/stream/stop")
def stop_stream(
    session_id: int,
    user: dict = Depends(access_control_service.get_current_user),
):
    # For now, stopping a stream ends the session record. Later we can split
    # stream state from session state if pause/resume becomes real.
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    access_control_service.require_session_access(user, session, "stream_stop")
    return session_service.stop_stream(session_id)
