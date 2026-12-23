# Audit, implementation and validation

## Original application inspection

The entire attached 743-line, 39,440-byte repcam.html was read. The original was a standalone HTML interface with MediaPipe Tasks Vision 0.10.14 imported from jsDelivr, its lite model downloaded separately, a canvas/video overlay, a single exercise counter, multiple profiles, a daily leaderboard and localStorage aggregate history (key repcam.v1). The original attachment is preserved byte-for-byte in original/repcam.html.

| Original finding | Upgraded behavior |
|---|---|
| A repetition was awarded when the working threshold was reached, not after return to start. | The new counter requires stable start → stable working endpoint → stable return. |
| The same generic elbow/knee/hip angle was reused across exercises without adequate posture constraints. | Exercise-specific features, endpoint values and a basic position/form gate. |
| The most visible side could switch frame-to-frame; lost tracking left old phase and smoothing in place. | Side locked during a cycle, confidence/visibility/viewport checks, reset on invalid tracking, side changes or >450 ms frame gap. |
| 300 ms rep cooldown alone did not reject a short or incomplete cycle. | Separate endpoint thresholds, smoothing, 100 ms endpoint dwell, exercise-specific minimum movement time, no incomplete cycles. |
| Manual minus could subtract a saved daily rep from another set; counts and sets were stored independently during a live session. | Adjustments affect only the current exercise. Raw automatic count and signed net manual adjustment are stored separately. |
| Model/CDN/Google font dependencies made offline use unreliable; GPU fallback covered initialization but not inference. | Assets bundled locally with no remote font, dynamic model load on demand, GPU to CPU fallback on initialization and inference failure, manual mode on failure. |
| No routine or separate time measurements, rest intervals, average session times or weight. | One-pass routines, independent timed activities, monotonic clock, between-exercise rest, detailed session snapshots and statistics. |
| Aggressive taunts included gendered insults and discouraged resting. | Optional neutral rep and rest feedback; no pressure or claim that pain should be ignored. |
| Storage exceptions were swallowed, and destructive clear/delete controls could erase data. | Storage failures and competing tab changes shown; backups, non-destructive import, no destructive history deletion; original preserved. |
| Legacy daily aggregates lacked per-session timing and set details. | Legacy history explicitly separate; no fabricated timing or retrospective detailed sessions. |
| Date and history UI were limited. | Local calendar periods, per-session detail, trends, real records, profile leaderboard, responsive light/dark views. |

## Tracking rules

Pose input consists of MediaPipe normalized 2D landmarks, converted to pixel coordinates for aspect ratio. Required joints must have visibility at least 0.65, presence at least 0.65 when present, and coordinates within frame margins. Pose detection, presence and tracking confidence are configured at 0.6. Side-view movements reject wide apparent torso/shoulder projection when both sides are visible. Use the near side, or select one working side for single-dumbbell curls/presses. Bilateral overhead press and curls require both arms to satisfy endpoints; alternating curls should be recorded manually or as separate single-arm entries.

The counter locks the side at stable start, uses exponential smoothing (75% latest sample), hysteresis between distinct endpoints, holds a threshold for at least 100 ms, and requires a full return after minimum movement duration (600–750 ms depending on movement). Nothing counts at the bottom alone. Losing required confidence, switching sides, a tracking gap over 450 ms, pausing, or changing exercise clears the half-cycle. A roughly 15 fps inference sampling cap reduces processing load. These are starting heuristics; movement speed, clothing, occlusion, camera perspective, anatomy, shallow but intentional movement, frame rate, and the landmark model all affect results. Aggressive filters may miss legitimate reps rather than count questionable ones. Manual correction remains available.

| Auto counter | Start → working → return threshold | Additional gate / limitations |
|---|---|---|
| Push-ups | Elbow ≥158° → ≤93° → ≥158° | Shoulders–hip–ankle alignment ≥150°, approximate horizontal torso, side view. Knee push-up variant uses hip–knee line, ≤95° working threshold. Camera should be low. |
| Bodyweight/goblet squats | Knee ≥160° → ≤105° → ≥160° | Side view with feet below hips/knees; cannot assess foot pressure, all knee motion or whether depth is suitable for the individual. |
| Dumbbell curls/hammer curls | Elbow ≥150° → ≤67° → ≥150° | Upright trunk and upper arm near sides; two dumbbells require both arms. Alternate curls need separate entries/manual counting. Grip and actual weight aren't measured. |
| Dumbbell overhead press | Elbow ≤107° → ≥155° → ≤107° | Upright and wrist above shoulders at extension; two arms must satisfy endpoints. Can't assess shoulder comfort, grip, or true vertical load. |
| Bent-over rows | Elbow ≥150° → ≤92° → ≥150° | Side view with stable hip hinge; visible side only. Does not verify far arm, load, or scapular movement. |
| Lying leg raises | Hip ≥155° → ≤110° → ≥155° | Approximate horizontal trunk and near-straight knees; not suited to bent-leg versions. Can't verify lumbar pressure. |
| Sit-ups | Hip ≥125° → ≤85° → ≥125° | Knees bent, side view; individual start positions may differ. Neck and spinal technique cannot be verified. |
| Calf raises | Heel/toe vertical separation normalized to torso ≤0.055 → ≥0.12 → ≤0.055 | Sensitive to camera height, shoes and foot occlusion; may require manual mode. No scale calibration or ankle rotation measurement. |
| Romanian deadlift | Hip ≥158° → ≤115° → ≥158° | Knee angle ≥135° with soft bend; side projection cannot verify spinal curvature, load position or balance. |
| Glute bridges | Hip ≤135° → ≥158° → ≤135° | Bent-knee position and feet below knees; cannot verify glute activation or pelvic tilt. |
| Forearm plank (timed) | No rep state | Approximate body alignment feedback only. Timer measures active phase, not AI-verified hold seconds. Knee plank variant requires manual judgment. |

Manual counting or timing is deliberately used for crunches, prone back extensions, floor press, reverse lunges, lateral arm raises, dead bugs, side plank, bird dog and warm-up/cooldown exercises because a single 2D camera is not currently reliable enough to distinguish their fine movements or alternating sides. Custom exercises are manual. No camera-based calorie, fatigue, load, pain or injury measurement is attempted.

## Smart rest policy

Base settings 45, 70, 95 seconds for light, moderate, demanding work (each user-adjustable 30–120 seconds). Small bounded offsets from measured active duration and completed reps/seconds. For two or more prior matching full-session rest intervals, use up to five most recent actual intervals and a gradual offset of 20% of the historical mean-minus-base difference, bounded at ±15 s; a modest +5 s when current reps are significantly below prior comparable reps. Suggestions rounded to 5 s and bounded 30–120 s. Users can override to 1–600 seconds, extend or pause at any time. This is a scheduling heuristic, not a fatigue or recovery measurement. Actual time already spent resting is never lost when restarting the timer.

## Tests

### Automated logic

31 Node tests passed (no dependencies). Exercise threshold sequences test each automatic exercise type with full cycles, holds, and no duplicates. Additional tests check partial motion, invalid starting state, rapid flicker after waiting, frame gaps, low confidence, side change, bilateral synchronization, geometric angle computation, and a representative synthetic 2D push-up landmark sequence. Timing tests cover exact elapsed accounting, automatic rest expiry including tick overshoot, pause/resume, add/restart/skip, interruption recovery, one-pass progression, final exercise, baseline corrections, overrides, bounded history adaptation, timing and rep averages, legacy CSV/JSON merging, backup validation and calendar filtering.

### Browser integration

A local Chromium browser (158 headless) using an isolated browser profile and fake webcam was tested with external network requests blocked. The actual bundled MediaPipe model and WebAssembly assets initialized and ran pose inference on fake camera frames. In a first browser run, the graphics path without usable graphics libraries returned an inference error; runtime CPU fallback was added. With a software graphics backend available, a subsequent full walkthrough passed: camera enable/disable, baseline seven corrected reps, next target seven, override to five, pause/add/restart/skip rest, reload interrupted session, complete all seven exercises including timed plank, summary, saved history reload, custom movement, routine addition, JSON download/restore without duplicate sessions, mobile layout width, and permission-denial/manual fallback. No external requests or JavaScript page errors were observed during the successful run.

The browser test uses fake video, and synthetic test landmarks/angles are constructed fixtures: these tests verify model loading, state logic, math and app workflow, **not empirical accuracy on actual footage of you exercising**. Actual full-range counts and camera-placement behavior should be checked with your webcam and your own representative movements. Do a short 3–5 rep trial for each supported exercise, compare to your manual count, and test partial reps and briefly hiding a joint. If mismatch persists, use manual corrections and send a short representative video only if you explicitly want to share it. No video is uploaded by this app. Windows launcher code is included but was not executed on a Windows machine here.

No synthetic session records from tests are included in the delivered application. Fresh installs have zero sessions and no invented progress values.
