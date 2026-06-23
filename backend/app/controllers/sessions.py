"""
Session controller — Epic E2 (live session & capture).

CC-5 (US2.1, Alexander): create a typed practice session (hand close-up / sweep)
CC-6 (US2.2, Baole): start live webcam session (WebRTC signalling lives here)

Stub: persists a session record. WebRTC signalling + live-stream wiring is left
for Baole; supervisor live-monitor (CC-9) lands in Sprint 3.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services import session_service

router = APIRouter(prefix="/api/sessions", tags=["sessions"])

TASK_TYPES = {"hand", "sweep"}


class CreateSessionRequest(BaseModel):
    owner_id: int
    task_type: str  # "hand" (close-up) | "sweep" (wide)


@router.post("", status_code=201)
def create_session(body: CreateSessionRequest):
    if body.task_type not in TASK_TYPES:
        raise HTTPException(status_code=400, detail="task_type must be 'hand' or 'sweep'")
    return session_service.create_session(body.owner_id, body.task_type)


@router.get("/{session_id}")
def get_session(session_id: int):
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    return session

# TODO (Baole, CC-6): POST /{session_id}/stream — WebRTC offer/answer signalling.
# TODO (Sprint 3, CC-9): WebSocket for supervisor live-monitor + feedback stream.
