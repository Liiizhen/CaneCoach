"""Supervisor controller - linked trainee foundation for Sprint 1."""
from fastapi import APIRouter, Depends

from app.repositories import user_repository
from app.services import access_control_service

router = APIRouter(prefix="/api/supervisor", tags=["supervisor"])


@router.get("/trainees")
def list_trainees(
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    # This is both display data and the permission boundary for supervisors.
    return user_repository.list_linked_trainees(user["id"])
