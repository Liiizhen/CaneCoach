"""Session lifecycle business logic (E2). See proposal SessionService."""
from app.repositories import session_repository


def create_session(owner_id: int, task_type: str, source: str = "live") -> dict:
    return session_repository.create(owner_id, task_type, source)


def list_sessions_for_user(user: dict):
    # Same endpoint, different view: supervisors get their linked trainees'
    # sessions, trainees get only their own.
    if user["role"] == "supervisor":
        return session_repository.list_for_supervisor(user["id"])
    return session_repository.list_by_owner(user["id"])


def get_session(session_id: int):
    return session_repository.get(session_id)


def start_stream(session_id: int) -> dict:
    session = session_repository.get(session_id)
    if session is None:
        return None
    # Friendly placeholder for the frontend: "the backend accepted this stream".
    # No frames are processed here yet.
    return {
        "session_id": session["id"],
        "status": "streaming",
        "message": "stream endpoint ready",
    }


def stop_stream(session_id: int):
    return session_repository.mark_ended(session_id)
