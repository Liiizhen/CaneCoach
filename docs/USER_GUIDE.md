# CaneCoach — User Guide

> This guide is written in plain language for trainees, their helpers, and
> O&M (Orientation & Mobility) supervisors. No technical knowledge is needed.
> For developers and system operators, see
> [`CLIENT_HANDOVER.md`](CLIENT_HANDOVER.md) and [`API.md`](API.md).

## What CaneCoach is

CaneCoach helps you practise long-cane technique in front of an ordinary
webcam. While you practise, the system watches your cane and body movement and
**speaks short corrections out loud** — the same way an instructor standing
beside you would. A supervisor can watch your practice live from another
computer, review your recordings afterwards, and add their own comments.

All feedback is spoken as well as shown on screen. You do not need to read
the screen to use a practice session.

## What you need

- A computer (Windows, Mac, or Linux) with a webcam — a laptop is fine
- The Chrome, Edge or Safari browser
- Enough space to stand about **4–6 metres back** from the camera, with your
  whole body — head to feet — in the picture. Every skill is coached from that
  one position, including the hand and grip check
- A friend or family member can help with the one-time setup below; after
  that, daily practice needs no sighted assistance

## Getting started

1. Open the CaneCoach address your organisation gave you.
2. Choose **Register** and create a trainee account (name, email, password).
3. Allow camera access when the browser asks. This question appears once.
4. Your supervisor links your account using your email address — tell them
   the email you registered with.

Supervisors register the same way but choose the **Supervisor** role and
enter the invite code provided with your deployment.

## Practising live (trainee)

1. From your dashboard, choose **Practice**.
2. Pick the skill: **Cane sweep** or **Hand & grip**. Both need the same
   framing — **stand back far enough that your whole body and the cane are in
   the picture**, about 4–6 m. Hand & grip finds your cane hand by first
   finding you, so a close-up of the hand alone gives it nothing to work
   with. Hold the cane as you normally would.
3. Press **Start**. Practise as your instructor taught you.
4. Listen: CaneCoach speaks a short cue whenever it notices something to
   correct, and stays quiet while your technique is good.
5. Press **Stop** when finished. The session is saved automatically so your
   supervisor can review it later.

### What each voice cue means

| You hear | It means | What to do |
|---|---|---|
| "Sweep a little wider" | Your cane arc is narrower than your shoulders | Let the cane swing a little further to each side |
| "Narrower arc" | Your arc is much wider than needed | Bring the sweep in closer to body width |
| "Move your hand to the midline" | Your cane hand has drifted to one side | Bring your hand back in front of your body centre |
| "Arc off-centre (left/right)" | The whole arc has drifted to one side | Re-centre the sweep in front of you |
| "Do not roll your wrist" | The wrist is rotating instead of moving side-to-side | Keep the grip steady; move from the wrist without rolling |
| "Keep the cane opposite your stepping foot" | Cane tip and stepping foot are on the same side (out of step) | Tap left when the right foot steps, and right when the left foot steps |
| "Slow down" | The cane is sweeping faster than you are walking | Aim for one sweep per step |
| "A bit faster" | The cane is sweeping slower than you are walking | Aim for one sweep per step |

The last three cues need your **feet visible** in the camera picture. If you
stand too close, or the camera cannot follow your feet, those checks switch
themselves off rather than guess. The speed cues also need a few seconds of
steady walking before they can say anything — they compare the rhythm of your
sweep with the rhythm of your steps, and that takes a little while to measure.

## Uploading a recorded video (trainee)

If you practised away from the computer, you can record on a phone and upload
the file from the **Record → Upload** page. CaneCoach automatically shrinks
large phone videos, analyses them, and adds the result to your history —
a 10-second phone clip is typically analysed in about 15 seconds.

## For supervisors

- **Link a trainee:** Trainees page → add by the trainee's account email.
- **Watch live:** when a linked trainee is practising, their session shows a
  green **Live now — watch** badge. Open it to see their camera view, the
  skeleton overlay, and every cue as it is spoken — exactly what the trainee
  hears, in real time.
- **Review afterwards:** open any finished session to replay the video with
  every AI cue pinned to its moment on the timeline. You can edit or delete
  cues you disagree with, and add your own timestamped notes — trainees see
  your curated feedback, so a human always has the final word.

## Accessibility features

- Every page announces itself and its controls out loud (can be toggled).
- **Settings panel:** adjust speech rate, turn speech on/off, and control
  focus announcements to suit screen-reader use.
- All controls are reachable by keyboard (Tab / Enter).
- Feedback is always spoken first; the visual overlay exists mainly for
  sighted supervisors and helpers.

## If something does not work

| Problem | Likely cause and fix |
|---|---|
| The camera will not start | The browser needs camera permission: look for the camera icon in the address bar and choose Allow. Camera access also requires the site to be opened over HTTPS or on the same computer (`localhost`). |
| No cues during sweep practice | Stand further back — your whole body, including feet, must be in the picture. Good, steady technique also produces silence: no news is good news. |
| No out-of-step cues | Your feet are probably out of the picture; step back until they are visible. |
| No cues in Hand & grip practice | Stand back so your **whole body and the cane** are in the picture, and hold the cane as usual. This view finds your cane hand by finding you first, so holding your hand up to the camera does not help — it stops it working. Good light and a plain background also help, because your hand is small in the picture. |
| An uploaded video fails to analyse | Very unusual formats may not be readable. Re-record with the phone's standard camera app, or contact your supervisor. |
| The voice is too fast or too slow | Open Settings and adjust the speech rate. |
