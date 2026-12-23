# RepCam Pro — offline home workout app

Updated project based on your original RepCam HTML, December 2026. This ZIP contains the application, model assets, launchers, source code, original app backup, and tests. No account, subscription, npm install, or internet connection is required to train.

## Start on Windows

1. Before switching, open your **old RepCam HTML at its original location in the same browser/profile**. Use **Export CSV** to back up existing profiles' daily totals (the original exports all profiles together). Keep the old file and CSV safe.
2. Download the ZIP. Right-click it → **Extract All**. Extract the whole RepCam-Pro directory to Documents (not just index.html). Do not move files out of vendor.
3. Open that directory and double-click **Start RepCam.bat**. A local server starts on loopback and opens the default browser. Keep its console open while using the app.
4. If the browser doesn't open, enter **http://127.0.0.1:8765/** in an up-to-date Chrome or Edge browser. Always use that exact address and the same browser profile to preserve local history.
5. If asked for webcam permission, select **Allow**. Camera access is optional. Manual mode works without it.
6. Open **Settings & data → Import JSON / original CSV** and select the CSV from step 1. Historical reps will appear in Progress → Original RepCam history and the profile leaderboard.
7. Export a full JSON backup periodically. Close the console when finished. Restart the launcher next time.

The PowerShell launcher does not need administrator privileges or Python. It binds only to 127.0.0.1 and serves static files. The batch file changes the script execution policy for that process only to allow the included launcher. Review the PowerShell file if desired. If your computer's policy prohibits scripts, use the alternative below; don't disable your system security settings.

### Alternative launcher (Python 3, if installed)

From the extracted folder, open a terminal and run:

    py -3 server.py

If py is unavailable but Python is installed as python, use python server.py. The script opens the same local address. Leave the terminal open. This is also an option on macOS/Linux using python3 server.py.

### Why not double-click index.html?

The original used an external ES module and downloaded its pose model at runtime. The new project serves ES modules, WebAssembly, and model data from a predictable loopback origin. Direct file:// access has browser-specific module/CORS, camera and local-storage behavior and is not a reliable launch method. The app displays a launch instruction if opened directly. No hosting, public URL, or internet is needed: localhost is your own computer. Don't change the host or port; browser storage is tied to the origin.

If port 8765 is in use, you may already have RepCam running; open the URL only if you know that is the existing RepCam server. Otherwise close the program using that port and restart. Use one RepCam tab at a time. The app detects a competing saved-data change and refuses to overwrite it; export this tab's JSON and reload to resolve the conflict.

## Your default workout

Start **Workout → Start workout**. The built-in one-pass routine is:

| Order | Exercise | Default equipment | Target |
|---|---|---|---|
| 1 | Push-ups | Bodyweight | Open baseline |
| 2 | Bodyweight squats | Bodyweight | Push-up count |
| 3 | Bent-over rows | Two dumbbells | Push-up count |
| 4 | Overhead press | Two dumbbells | Push-up count |
| 5 | Biceps curls | Two dumbbells | Push-up count |
| 6 | Lying leg raises | Bodyweight | Push-up count |
| 7 | Forearm plank | Bodyweight | 30 seconds |

The default is 10 kg per dumbbell (you can enter 9.8 kg). It is a record of what you use, not a recommended load. Switch to one dumbbell, a bodyweight alternative, or skip an exercise if necessary. The list is saved under Routines; reorder, add/remove exercises, create/duplicate a routine, and set individual target overrides. Add optional warm-ups and cooldowns from the exercise library and reorder them deliberately. No rounds are generated.

### Training workflow

1. Enable the camera if wanted. Place the camera as described next to the video. For automatic counting, start in the indicated position before moving.
2. Select Start exercise. Rep counting and active timing start only then. Manual mode supports + and − corrections; pressing + from Ready also starts the active timer. Complete your comfortable push-up set, then correct the count if needed before Finish exercise. The corrected positive count becomes the default target for other rep exercises. If push-ups are skipped or zero, subsequent auto targets use each movement's library default.
3. Reaching a target never forces you to continue or finish automatically. A sound and message mark the target; select Finish exercise when finished. Timed exercises use their independent seconds target and record active timer time (not AI-certified hold time).
4. After a completed exercise, rest starts automatically. Adjust, pause, restart, add 15 seconds or skip. At zero, the next movement becomes Ready. Start it when positioned; time spent setting up is recorded separately. No final rest after the last movement, and no rest for simply skipping an exercise.
5. At completion see the summary and compare with your previous session. History saves automatically. End & save session records a partial workout without marking the whole routine complete. An interrupted session reopens paused with checkpointed activity.
6. In Exercises, search/filter by muscle group, difficulty, equipment or warm-up/cooldown. Star favorites, add a custom exercise (manual tracking), add to the selected routine, or use Quick set for a single-exercise session.

Optional local sound and voice settings are in Settings. Browser audio needs a user gesture. Voice only uses a locally available English speech voice (otherwise silent); audio availability depends on device and browser. Backgrounding an active exercise automatically pauses it; a rest may continue while the tab is hidden. Switching to another app page pauses the workout and closes the camera.

## Data, privacy and backup

- Live rep results, manual adjustments, targets, unit, dumbbell count/weight, per-exercise active duration, actual rest intervals, session times, routines, preferences, favorites and profiles live in browser localStorage. The app uses a new versioned key, repcam.pro.v3, not the original key.
- Camera streams, pose computation and skeleton drawings stay on-device. No footage is recorded, sent, or saved. The core app requests no external network resources. The local server is not a cloud host.
- JSON exports are full backups; CSV exports are readable exercise-level reports plus original aggregate rows. Reimport Pro backups as JSON; the CSV importer accepts the original RepCam CSV format. Import combines history by session ID, keeps original daily totals separate, merges profiles, and restores settings if confirmed. Conflicting routine versions are kept as additional imported copies. Duplicate legacy imports use the largest aggregate value per day/profile/exercise to avoid inflating counts.
- Original data is only automatically detected if it is accessible at the same browser origin. Existing file:// storage generally does not transfer to localhost. Export from the old file first. The preserved original file in original/repcam.html is a source backup, not a copy of your browser history.
- If the old app's internet dependencies fail and you cannot export CSV, open the old file at its original path in Chrome/Edge and use DevTools Console to inspect the command localStorage.getItem('repcam.v1'). If there is a value, copy it into a text file saved as original-backup.json, then import that file. If the value is null, verify the original path/browser profile. No lost history can be reconstructed from the attachment itself.
- Daily/weekly/monthly filters use local calendar periods (week starts Monday). All-time personal records use completed entries. Session reps include recorded rep counts, including corrections; timed seconds are never reps. Average active time uses completed exercises, average rest uses recorded intervals, average rep count uses completed rep-type exercises, fastest/longest use completed routines. Early-ended sessions are included in session averages; different routines may not be comparable. Original aggregate rows have no timestamps/durations beyond the date, so they are not used to invent session timing or averages.
- Active + rest + paused/setup = measured elapsed workout time. Timers use monotonic time in a running page; on reload the downtime since the last checkpoint is counted as paused instead of guessing training activity. The draft is checkpointed each second and on transitions/page exit. A sudden crash can lose up to the latest unsaved interval; changing system time during a closed session can affect downtime estimates. Browser rest countdown expiry is computed from elapsed time, not interval callback count.
- Browser private mode, data clearing, storage limits, profile changes and origin changes can affect saved data. Keep JSON backup copies outside the app. Storage failures are displayed instead of silently claiming a save.

## Tracking implementation and limitations

See AUDIT_AND_TESTS.md for the original code audit, state-machine thresholds, supported movements, representative sequence test results and known limitations. Camera detection is experimental and not a medical or biomechanical certification. If it misses a rep, use correction controls and avoid forcing depth or continuing through discomfort. The reference thresholds are technical heuristics rather than personal form prescriptions.

## Files and maintenance

- index.html, styles.css, app.js: interface, state flow, persistence, dashboard.
- exercises.js: exercise definitions and original IDs.
- pose.js: feature measurement, confidence checks and full-cycle state machine.
- camera.js: local pose model initialization, GPU/CPU fallback, video controls and skeleton.
- core.js: session timing, rest, progression, statistics, import validation and data format.
- vendor: pinned MediaPipe Tasks Vision 0.10.14, full pose model and both SIMD/non-SIMD WASM variants, with source manifest and license.
- original/repcam.html: unmodified original attachment.
- Start RepCam.bat, start-repcam.ps1, server.py: local launchers.
- tests/core.test.js: automated pure-logic and representative synthetic landmark tests. Run node --test tests/core.test.js with Node 18+ if you want to rerun them.
- tests/browser.cjs: optional browser integration test. It requires Node/Playwright and a compatible Chromium installed separately for testing only. Start the server first, install Playwright into a development environment and use node tests/browser.cjs. The script uses a fake camera, isolated browser storage, a temporary screenshot/output folder and blocks all external requests. Set CHROMIUM_PATH if using a custom Chromium binary. The app itself does not need Playwright or Node.

Windows PowerShell implementation was not executed on Windows in the development environment. The app, including assets, was tested in a local Chromium browser served over loopback using Python. If your PowerShell policy or browser configuration prevents launching, use the Python alternative above and the same exact address.

## iPhone installation
See [IPHONE_SETUP.md](IPHONE_SETUP.md) for free hosting, installation and offline verification.
