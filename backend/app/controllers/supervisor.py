"""Supervisor controller - linked trainee foundation for Sprint 1."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.repositories import user_repository
from app.services import access_control_service

router = APIRouter(prefix="/api/supervisor", tags=["supervisor"])


class LinkTraineeRequest(BaseModel):
    email: str


@router.get("/trainees")
def list_trainees(
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    # This is both display data and the permission boundary for supervisors.
    return user_repository.list_linked_trainees(user["id"])


@router.post("/trainees", status_code=201)
def link_trainee(
    body: LinkTraineeRequest,
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    """Link an existing trainee account (by email) to this supervisor."""
    trainee = user_repository.get_by_email(body.email.strip().lower())
    if trainee is None or trainee["role"] != "trainee":
        raise HTTPException(status_code=404, detail="no trainee account with that email")
    if not user_repository.link_trainee(user["id"], trainee["id"]):
        raise HTTPException(status_code=409, detail="trainee is already linked")
    return {"id": trainee["id"], "full_name": trainee["full_name"], "email": trainee["email"]}


@router.delete("/trainees/{trainee_id}", status_code=204)
def unlink_trainee(
    trainee_id: int,
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    """Remove the link only: the trainee keeps their account, sessions and videos;
    this supervisor just loses access to them."""
    if not user_repository.unlink_trainee(user["id"], trainee_id):
        raise HTTPException(status_code=404, detail="trainee is not linked to you")
