# ShuttleVision

A singles badminton video workspace for recording rallies, reviewing contacts and measuring court movement. The project reports observations with video timestamps and distinguishes manual records from estimates.

The React client runs on Vercel. Video analysis runs locally, with an optional Python tracking service.

## [Open the dashboard](https://shuttlevision-fahad.vercel.app)

The starting match is a simulation. Open a local singles video to start an empty log. The hosted app processes the recording in your browser. It stores events and position samples in local storage under the file name, size and modification time. Reopening the same file in the same browser restores the log. Clearing site data removes saved matches.

### Review a recording

1. Use a fixed camera behind a baseline with all four singles corners visible. Use a browser-compatible video such as H.264 MP4.
2. Pause and select **Mark corners**. Click far left, far right, near right, near left at the intersections of the singles sidelines and baselines. Recalibrating clears previous player tracks.
3. Choose **Track in browser**. Scanning samples six frames per second and can take several minutes. P1 begins at the far end. Select **Switch ends** at each change. Click a switch timestamp to remove it.
4. Mark each rally from its start to its end. Click a rally or duration bar to seek, use the pencil to edit times and enter a winner when confirmed. The totals count recorded wins across the video. An unassigned winner contributes to neither total.
5. Use **Log shot** at contact and edit the player or type in the Shots tab. Each shot belongs to the rally containing its timestamp, including the start and excluding the end. Removing a rally keeps its shots in the log.
6. Use **Mark shuttle** on paused frames. The step controls move by 40 ms. Dots show manually recorded image positions from the last 650 ms. The shuttle is airborne so its image position is not projected onto the floor.
The app estimates shirt colors from the first few seconds. Select a player label to correct it. If the colors match or detection is unclear, use the starting ends to tell players apart.

### How to interpret movement

EfficientDet-Lite0 estimates player positions from the bottom center of each person box. The tracker assigns one detection per half and uses a homography onto a 5.18 × 13.4 m court. Positions are normalized from the far left. The map rotates the far baseline to the left. Heatmap intensity is relative to each player's busiest cell. Coverage is the percentage of samples with a position on that player's side.

Movement totals span the recording, including breaks. Distance ignores gaps over 450 ms, jumps above 10 m/s and transitions between rallies or court ends. A 12 cm movement threshold reduces jitter. Speed divides estimated distance by accepted tracking time. Occlusion, off-court movement, camera changes and spectators can affect results. Validate estimates against your footage.

Rallies, winners, contacts, shot types and shuttle positions are manually recorded. The app makes no coaching judgments. There is no automatic line calling or scoring.

### Development

Use Node 24 and npm. Run `npm ci`, `npm test`, then `npm run dev`. Production builds use `npm run build`. Vercel deploys the Vite client from main.

### Optional local YOLO service

Use Python 3.11–3.13 in a virtual environment. Run these commands from the repository root after installing the frontend dependencies.

```sh
npm run build
python -m pip install -r requirements.txt
python -m uvicorn tracker:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000 to use **Local YOLO**. This sends the file to the local process. It downloads YOLO11n weights on first use and deletes temporary footage when processing finishes. Use constant-frame-rate video for this path. Keep this single-user service on loopback.

Browser detector attribution is in public/NOTICE.txt. The optional Python service uses [Ultralytics](https://github.com/ultralytics/ultralytics).
