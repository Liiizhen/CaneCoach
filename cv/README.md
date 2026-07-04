# CV pipeline (Sprint 1 feasibility spike → Sprint 2 build)

Owner: Nelson (CV/ML). De-risks the Sprint 2 algorithm work (proposal §III-C, Fig 9).

Pipeline (Fig 9): live webcam frame → MediaPipe Hands(21) + BlazePose(33) →
fine-tuned YOLO-nano cane detector + OpenCV Hough (shaft/tip) → roll / width /
speed events vs expert thresholds → low-confidence suppressed → spoken cue.

## Spike goals (Sprint 1)
- [ ] MediaPipe Hands + BlazePose run real-time on a CPU laptop over client sample videos
- [ ] Prototype YOLO-nano cane detection on the same clips
- [ ] Confirm wrist-roll angle is recoverable frame-to-frame
- [ ] Measure frame-to-cue latency (target ~1s)

See `pipeline.py` for the stub interface the backend feedback service will call.
