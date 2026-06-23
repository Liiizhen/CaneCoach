"""
Real-time CV pipeline interface (proposal Fig 9). Sprint 1 = feasibility spike;
Sprint 2 = real implementation. Stub only — defines the shape the backend
feedback service consumes.
"""
from dataclasses import dataclass


@dataclass
class FeedbackEvent:
    kind: str        # "roll" | "width" | "speed"
    cue: str         # spoken text, e.g. "a little wider"
    value: float
    confidence: float
    t_ms: int


def analyse_frame(frame, task_type: str):
    """Analyse one webcam frame, return a FeedbackEvent or None.

    TODO (Nelson, Sprint 2):
      - MediaPipe Hands(21) + BlazePose(33) landmarks
      - YOLO-nano cane detection + OpenCV Hough for shaft/tip
      - task_type == 'hand': wrist-roll angle + grip alignment vs expert threshold
      - task_type == 'sweep': width (shoulder-normalised) + cadence vs expert range
      - suppress events below a confidence floor (no false cues)
    """
    raise NotImplementedError("CV pipeline — Sprint 2 (Fig 9)")
