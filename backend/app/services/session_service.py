"""Session lifecycle business logic (E2). See proposal SessionService."""
from app.repositories import session_repository


def create_session(owner_id: int, task_type: str) -> dict:
    # TODO (Alexander, CC-5): verify owner exists; attach to RBAC scope.
    return session_repository.create(owner_id, task_type)


def get_session(session_id: int):
    return session_repository.get(session_id)
