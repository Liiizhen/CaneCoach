"""Feedback controller — Epic E5 (video upload -> CV analysis -> spoken cues).

Fills the Sprint 1 stub: an uploaded practice clip is run through the CV pipeline
(cv/pipeline.py) and the resulting feedback events are returned for the review page.

Also hosts the live-practice WebSocket (E3/E4): the browser streams webcam JPEG
frames; per the session's task_type we run the sweep student (ONNX) or MediaPipe
hand pipeline per frame and push back keypoints + spoken-cue events.
"""
import asyncio
import base64
import json
import os
import shutil
import subprocess
import tempfile
import time

import cv2
import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.repositories import annotation_repository, audit_repository, feedback_repository, session_repository, user_repository
from app.services import access_control_service, auth_service, session_service
from app.cv import pipeline
from app.cv.guidance import FarGuidance, NearGuidance

router = APIRouter(prefix="/api", tags=["feedback"])

TASK_TYPES = {"hand", "sweep"}
VIDEOS_DIR = os.environ.get("VIDEOS_DIR", "/app/videos")
VIDEO_SUFFIXES = {".mp4", ".webm", ".mov"}
MAX_UPLOAD_BYTES = 500 * 1024 * 1024        # matches nginx client_max_body_size


def _archive_thumbnail(video_path: str, session_id: int):
    """Write {id}_thumb.jpg (true middle frame) and return duration in ms.

    Streamed MediaRecorder webm has no index: FRAME_COUNT reports 0 and
    set(POS_FRAMES) silently lands back on frame 0, so count with grab() and
    verify the position after seeking - walk frame by frame when seek lies."""
    try:
        cap = cv2.VideoCapture(video_path)
        fps = cap.get(cv2.CAP_PROP_FPS) or 0
        n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if n <= 0:
            n = 0
            while cap.grab():
                n += 1
        cap.release()
        if n <= 0:
            return None
        target = n // 2

        ok, frame = False, None
        cap = cv2.VideoCapture(video_path)
        cap.set(cv2.CAP_PROP_POS_FRAMES, target)
        if int(cap.get(cv2.CAP_PROP_POS_FRAMES)) >= target > 0:   # seek actually worked
            ok, frame = cap.read()
        if not ok:                                                # seek lied: walk there
            cap.release()
            cap = cv2.VideoCapture(video_path)
            for _ in range(target):
                if not cap.grab():
                    break
            ok, frame = cap.retrieve()
        if not ok:                                                # last resort: first frame
            cap.release()
            cap = cv2.VideoCapture(video_path)
            ok, frame = cap.read()
        if ok and frame is not None:
            h, w = frame.shape[:2]
            scale = 320.0 / max(w, 1)
            thumb = cv2.resize(frame, (320, max(int(h * scale), 1)))
            cv2.imwrite(os.path.join(VIDEOS_DIR, f"{session_id}_thumb.jpg"), thumb)
        cap.release()
        return int(n / fps * 1000) if fps > 0 else None
    except Exception:
        return None                                  # a session without a thumb is fine


def _normalise_upload(path):
    """Transcode an upload to <=480p/<=30fps H.264 before analysis and storage.

    Phone uploads arrive as 1080p-4K/60fps HEVC: 10x the pixels the 320px
    model input needs, twice the frames the rules need, and HEVC does not play
    in every browser. One ffmpeg pass fixes all three (client request, 3 Aug
    meeting: shrink uploads / speed up analysis). Returns the new path, or
    None to keep the original (ffmpeg missing or codec it cannot read).
    """
    out = path + "_norm.mp4"
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", path,
           "-vf", "scale=-2:'min(480,ih)'", "-r", "30",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "28",
           "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", out]
    try:
        subprocess.run(cmd, check=True, timeout=600,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if os.path.getsize(out) > 0:
            return out
    except Exception:
        pass
    if os.path.exists(out):
        os.unlink(out)
    return None


@router.post("/upload/video")
async def upload_and_analyse(
    request: Request,
    video: UploadFile = File(...),
    task_type: str = Form("sweep"),
    session_id: int | None = Form(None),
    analyse: bool = Form(True),
    user: dict = Depends(access_control_service.require_role("trainee")),
):
    """Analyse an uploaded clip. With session_id the video attaches to that
    existing session (live practice records client-side and archives on stop;
    analyse=false because its events were already persisted by the WS)."""
    if task_type not in TASK_TYPES:
        raise HTTPException(status_code=400, detail="task_type must be 'hand' or 'sweep'")

    session = None
    if session_id is not None:
        session = session_service.get_session(session_id)
        if session is None or session["owner_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="not your session")

    # The stored extension never comes from the client: an uploaded ".html"
    # would otherwise be served back inline from /api/videos/{id}.
    suffix = os.path.splitext(video.filename or "")[1].lower()
    if suffix not in VIDEO_SUFFIXES:
        suffix = ".mp4"

    def _analyse_and_store(suffix):
        """ffmpeg + whole-video inference + DB + file move: seconds to minutes of
        blocking work, so it runs in a worker thread (live sockets share the loop)."""
        # ANALYSE FIRST, then normalise for the archive. The rolling check reads
        # the hand, which does not survive the downscale to 480p: on a far-view
        # shot the grip crop loses three quarters of its pixels and hand21
        # recovers a knuckle angle on 8% of frames instead of 40% — too sparse
        # for the three-second window the roll rule needs, so rolling went
        # undetected. Analysing the original also lets the body pass and the
        # roll pass share one decode instead of two (13 s clip: 29.5 s -> 27.9 s
        # end to end), while the archive stays the small H.264 copy the client
        # asked for and every browser can play.
        probe = cv2.VideoCapture(tmp.name)
        readable = probe.isOpened() and probe.read()[0]
        probe.release()
        if not readable:
            # not a video (or a codec nothing here can decode): without this the
            # request "succeeded" with an empty analysis and a junk session
            raise HTTPException(status_code=400,
                                detail="that file could not be read as a video")
        events = pipeline.analyse_video(tmp.name, task_type) if analyse else []
        norm = _normalise_upload(tmp.name)
        if norm:
            os.unlink(tmp.name)
            store_path, suffix = norm, ".mp4"
        else:
            store_path = tmp.name

        # standalone upload becomes its own (ended) session record
        own_session = session is None
        sess = session or session_service.create_session(user["id"], task_type, source="upload")
        try:
            session_repository.mark_ended(sess["id"])
            if analyse:
                feedback_repository.delete_by_session(sess["id"])   # replace, not stack
                feedback_repository.bulk_insert(sess["id"], events)

            os.makedirs(VIDEOS_DIR, exist_ok=True)
            for name in os.listdir(VIDEOS_DIR):
                if os.path.splitext(name)[0] in (str(sess["id"]), f"{sess['id']}_thumb"):
                    os.unlink(os.path.join(VIDEOS_DIR, name))   # re-upload leaves no stale twin/thumb
            final_path = os.path.join(VIDEOS_DIR, f"{sess['id']}{suffix}")
            shutil.move(store_path, final_path)   # tmp fs -> volume: move, not rename
            session_repository.set_duration(sess["id"], _archive_thumbnail(final_path, sess["id"]))
        except Exception:
            if own_session:      # a half-stored upload must not leave an empty session in history
                feedback_repository.delete_by_session(sess["id"])
                session_repository.delete(sess["id"])
            raise
        return events, sess

    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        size = 0
        while True:                       # streamed, never the whole clip in RAM
            chunk = await video.read(1024 * 1024)
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_UPLOAD_BYTES:
                raise HTTPException(status_code=413, detail="video too large")
            tmp.write(chunk)
        tmp.close()
        events, session = await run_in_threadpool(_analyse_and_store, suffix)
    except Exception:
        for p in (tmp.name, tmp.name + "_norm.mp4"):
            if os.path.exists(p):
                os.unlink(p)
        raise

    # <video> tags cannot send an Authorization header, so the playback URL
    # carries the caller's token as a query param (same pattern as the live WS).
    auth = request.headers.get("authorization", "")
    token = auth.split(" ", 1)[1] if " " in auth else ""
    return {"task_type": task_type, "count": len(events), "events": events,
            "session_id": session["id"],
            "video_url": f"/api/videos/{session['id']}?token={token}"}


def _user_from_token(token: str):
    payload = auth_service.decode_token(token)
    return user_repository.get_by_id(int(payload["sub"])) if payload else None


@router.get("/videos/{session_id}")
def get_session_video(session_id: int, token: str = ""):
    user = _user_from_token(token)
    session = session_service.get_session(session_id)
    if user is None or session is None:
        raise HTTPException(status_code=404, detail="not found")
    access_control_service.require_session_access(user, session, "video_read")
    for name in os.listdir(VIDEOS_DIR) if os.path.isdir(VIDEOS_DIR) else []:
        if os.path.splitext(name)[0] == str(session_id):
            # forced: never let a guessed media type serve a stored file inline
            media = "video/webm" if name.endswith(".webm") else "video/mp4"
            return FileResponse(os.path.join(VIDEOS_DIR, name), media_type=media)
    raise HTTPException(status_code=404, detail="no video stored for this session")


@router.get("/video-analysis/history")
def video_analysis_history(user: dict = Depends(access_control_service.require_role("trainee"))):
    """Record page history list: the user's ended sessions in the shape the
    frontend's VideoAnalysisRecord expects."""
    ended = [s for s in session_repository.list_by_owner(user["id"]) if s["status"] == "ended"]
    viewed = audit_repository.sessions_viewed_by_supervisor([s["id"] for s in ended])
    return [{
        "id": str(s["id"]),
        "date": s["started_at"].isoformat() if s.get("started_at") else "",
        "taskType": s["task_type"],
        "source": s.get("source") or "live",
        "durationMs": s.get("duration_ms"),
        "cueCount": s.get("cue_count", 0),
        "status": "reviewed" if s["id"] in viewed else "pending",
    } for s in ended]


@router.get("/videos/{session_id}/thumb")
def get_session_thumb(session_id: int, token: str = ""):
    user = _user_from_token(token)
    session = session_service.get_session(session_id)
    if user is None or session is None:
        raise HTTPException(status_code=404, detail="not found")
    # No audit here on purpose: list pages fetch thumbs in bulk, and a thumb
    # load must not flip the "reviewed by supervisor" flag.
    if not access_control_service.can_access_session(user, session):
        raise HTTPException(status_code=403, detail="not allowed")
    path = os.path.join(VIDEOS_DIR, f"{session_id}_thumb.jpg")
    if os.path.exists(path):
        return FileResponse(path)
    raise HTTPException(status_code=404, detail="no thumbnail for this session")


@router.get("/sessions/{session_id}/events")
def get_session_events(
    session_id: int,
    user: dict = Depends(access_control_service.get_current_user),
):
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    access_control_service.require_session_access(user, session, "events_read")
    return {"session_id": session_id, "task_type": session["task_type"],
            "events": feedback_repository.list_by_session(session_id)}


class AnnotationRequest(BaseModel):
    t_ms: int
    kind: str = "info"
    text: str


@router.get("/sessions/{session_id}/annotations")
def list_annotations(
    session_id: int,
    user: dict = Depends(access_control_service.get_current_user),
):
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    access_control_service.require_session_access(user, session, "annotations_read")
    return {"session_id": session_id,
            "annotations": annotation_repository.list_by_session(session_id)}


@router.post("/sessions/{session_id}/annotations", status_code=201)
def add_annotation(
    session_id: int,
    body: AnnotationRequest,
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    """Coaching notes are supervisor-only; trainees read them, they don't write."""
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    access_control_service.require_session_access(user, session, "annotations_write")
    if body.kind not in ("positive", "warning", "info"):
        raise HTTPException(status_code=400, detail="invalid kind")
    row = annotation_repository.create(session_id, user["id"], body.t_ms, body.kind, body.text)
    return {**row, "author": user["full_name"]}


class EventEditRequest(BaseModel):
    cue: str


@router.patch("/events/{event_id}")
def edit_feedback_event(
    event_id: int,
    body: EventEditRequest,
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    """Supervisors may reword an AI cue; the kind/value/timing stay untouched."""
    event = feedback_repository.get_event(event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event not found")
    session = session_service.get_session(event["session_id"])
    access_control_service.require_session_access(user, session, "events_edit")
    if not body.cue.strip():
        raise HTTPException(status_code=400, detail="cue must not be empty")
    return feedback_repository.update_event_cue(event_id, body.cue.strip())


@router.delete("/events/{event_id}", status_code=204)
def delete_feedback_event(
    event_id: int,
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    """Supervisors can curate away false-positive AI cues; the trainee then no
    longer sees them either (single source of truth)."""
    event = feedback_repository.get_event(event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event not found")
    session = session_service.get_session(event["session_id"])
    access_control_service.require_session_access(user, session, "events_delete")
    feedback_repository.delete_event(event_id)


@router.patch("/annotations/{annotation_id}")
def edit_annotation(
    annotation_id: int,
    body: AnnotationRequest,
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    row = annotation_repository.get(annotation_id)
    if row is None:
        raise HTTPException(status_code=404, detail="annotation not found")
    if row["author_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="only the author can edit a note")
    if body.kind not in ("positive", "warning", "info"):
        raise HTTPException(status_code=400, detail="invalid kind")
    updated = annotation_repository.update(annotation_id, body.kind, body.text)
    return {**updated, "author": user["full_name"]}


@router.delete("/annotations/{annotation_id}", status_code=204)
def delete_annotation(
    annotation_id: int,
    user: dict = Depends(access_control_service.require_role("supervisor")),
):
    row = annotation_repository.get(annotation_id)
    if row is None:
        raise HTTPException(status_code=404, detail="annotation not found")
    if row["author_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="only the author can delete a note")
    annotation_repository.delete(annotation_id)


# Supervisor live-monitor (US2.5): read-only mirrors of active trainee streams.
# In-memory is fine — watchers only make sense while the trainee socket lives
# in this same process.
_watchers: dict[int, set] = {}


_watcher_busy: set = set()


async def _send_to_watcher(session_id: int, w, packet: str):
    try:
        await w.send_text(packet)
    except Exception:
        ws_set = _watchers.get(session_id)
        if ws_set is not None:
            ws_set.discard(w)
    finally:
        _watcher_busy.discard(w)


def _forward_to_watchers(session_id: int, jpeg: bytes, out: dict):
    """Fire-and-forget: a slow supervisor must never stall the trainee's cues,
    so a watcher whose previous send is still in flight just misses this frame."""
    ws_set = _watchers.get(session_id)
    if not ws_set:
        return
    packet = json.dumps({**out, "frame": base64.b64encode(jpeg).decode()})
    for w in list(ws_set):
        if w in _watcher_busy:
            continue
        _watcher_busy.add(w)
        asyncio.create_task(_send_to_watcher(session_id, w, packet))


async def _notify_watchers_end(session_id: int):
    for w in list(_watchers.get(session_id, ())):
        try:
            await w.send_json({"end": True})
        except Exception:
            pass


@router.websocket("/sessions/{session_id}/stream/watch")
async def live_stream_watch(ws: WebSocket, session_id: int, token: str = ""):
    """Supervisor live-monitor (US2.5): joins a trainee's live session read-only
    and receives the same frames, keypoints and cues the trainee sees. Access
    is the standard session rule (linked supervisors / owner / admin)."""
    payload = auth_service.decode_token(token)
    user = user_repository.get_by_id(int(payload["sub"])) if payload else None
    session = session_service.get_session(session_id)
    if user is None or session is None:
        await ws.close(code=4401)
        return
    try:
        access_control_service.require_session_access(user, session, "watch_ws")
    except HTTPException:
        await ws.close(code=4403)
        return
    await ws.accept()
    _watchers.setdefault(session_id, set()).add(ws)
    try:
        while True:
            await ws.receive_text()        # keepalives ignored; raises on disconnect
    except WebSocketDisconnect:
        pass
    finally:
        ws_set = _watchers.get(session_id)
        if ws_set is not None:
            ws_set.discard(ws)
            if not ws_set:
                _watchers.pop(session_id, None)
        _watcher_busy.discard(ws)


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
    # Write path: frames streamed here become the owner's session events, so a
    # linked supervisor may watch (/stream/watch) but never stream into it.
    if session["owner_id"] != user["id"]:
        await ws.close(code=4403)
        return

    task = session["task_type"]
    await ws.accept()
    guide = FarGuidance() if task == "sweep" else NearGuidance()
    # Live hand roll runs hand21 on a crop the pose model places around the
    # grip. HAND21_LIVE=0 falls back to MediaPipe Hands, which expects a hand
    # filling the frame — the right model for a true close-up, and the wrong
    # one at practice distance, where it found a hand in 1% of our frames.
    # Only build the MediaPipe landmarker when that fallback is selected:
    # loading it costs a second of TFLite start-up the default path never uses.
    _use_mediapipe = task == "hand" and os.environ.get("HAND21_LIVE") == "0"
    hand = pipeline.new_hand_landmarker() if _use_mediapipe else None
    hand_target = pipeline.HandTarget() if _use_mediapipe else None
    t0 = time.monotonic()
    fired = []                     # events of this live session -> persisted on disconnect
    try:
        while True:
            data = await ws.receive_bytes()
            frame = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
            if frame is None:
                continue
            t = time.monotonic() - t0
            if task == "sweep":            # inference blocks: off the event loop
                out = await run_in_threadpool(pipeline.sweep_live_frame, frame, t, guide)
            else:
                fn = (pipeline.hand_live_frame if _use_mediapipe
                      else pipeline.hand21_live_frame)
                out = await run_in_threadpool(fn, frame, t, hand, guide, hand_target)
            for e in out.get("events") or []:
                fired.append({"kind": e["kind"], "cue": e["cue"], "value": e["value"],
                              "confidence": e["confidence"], "t_ms": int(e["t"] * 1000)})
            await ws.send_json(out)
            _forward_to_watchers(session_id, data, out)
    except WebSocketDisconnect:
        pass
    finally:
        await _notify_watchers_end(session_id)
        if hand is not None:
            hand.close()
        try:
            feedback_repository.bulk_insert(session_id, fired)
            session_service.stop_stream(session_id)   # a dropped socket still ends the session
        except Exception as exc:       # must never crash the socket teardown, but never silent
            print(f"[live] teardown persist failed for session {session_id}: {exc}")
