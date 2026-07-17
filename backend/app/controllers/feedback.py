"""Feedback controller — Epic E5 (video upload -> CV analysis -> spoken cues).

Fills the Sprint 1 stub: an uploaded practice clip is run through the CV pipeline
(cv/pipeline.py) and the resulting feedback events are returned for the review page.

Also hosts the live-practice WebSocket (E3/E4): the browser streams webcam JPEG
frames; per the session's task_type we run the sweep student (ONNX) or MediaPipe
hand pipeline per frame and push back keypoints + spoken-cue events.
"""
import os
import tempfile
import time

import cv2
import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect

from app.repositories import user_repository
from app.services import access_control_service, auth_service, session_service
from app.cv import pipeline
from app.cv.guidance import FarGuidance, NearGuidance

router = APIRouter(prefix="/api", tags=["feedback"])

TASK_TYPES = {"hand", "sweep"}


@router.post("/upload/video")
async def upload_and_analyse(
    video: UploadFile = File(...),
    task_type: str = Form("sweep"),
    user: dict = Depends(access_control_service.require_role("trainee")),
):
    if task_type not in TASK_TYPES:
        raise HTTPException(status_code=400, detail="task_type must be 'hand' or 'sweep'")

    suffix = os.path.splitext(video.filename or "clip.mp4")[1] or ".mp4"
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        tmp.write(await video.read())
        tmp.close()
        events = pipeline.analyse_video(tmp.name, task_type)
    finally:
        os.unlink(tmp.name)

    return {"task_type": task_type, "count": len(events), "events": events}


@router.websocket("/sessions/{session_id}/stream/ws")
async def live_stream_ws(ws: WebSocket, session_id: int, token: str = ""):
    """Live practice: binary JPEG frames in -> per-frame keypoints + cues out.

    Auth via ?token= (WebSocket cannot send an Authorization header from the
    browser). The session's task_type picks the model: sweep -> pose student,
    hand -> MediaPipe hand roll.
    """
    payload = auth_service.decode_token(token)
    user = user_repository.get_by_id(int(payload["sub"])) if payload else None
    session = session_service.get_session(session_id)
    if user is None or session is None:
        await ws.close(code=4401)
        return
    try:
        access_control_service.require_session_access(user, session, "stream_ws")
    except HTTPException:
        await ws.close(code=4403)
        return

    task = session["task_type"]
    await ws.accept()
    guide = FarGuidance() if task == "sweep" else NearGuidance()
    hand = pipeline.new_hand_landmarker() if task == "hand" else None
    t0 = time.monotonic()
    try:
        while True:
            data = await ws.receive_bytes()
            frame = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
            if frame is None:
                continue
            t = time.monotonic() - t0
            if task == "sweep":
                out = pipeline.sweep_live_frame(frame, t, guide)
            else:
                out = pipeline.hand_live_frame(frame, t, hand, guide)
            await ws.send_json(out)
    except WebSocketDisconnect:
        pass
    finally:
        if hand is not None:
            hand.close()
