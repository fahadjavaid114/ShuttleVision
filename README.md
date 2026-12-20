# ShuttleVision

[Open ShuttleVision](https://shuttlevision-fahad.vercel.app) · [Build checks](https://github.com/fahadjavaid114/ShuttleVision/actions/workflows/verify.yml)

Review a singles badminton recording, map each player's movement and jump from a rally or shot back to the video. The interactive demo uses simulated match data.

![ShuttleVision demo with player trails, rally log and match statistics](docs/dashboard.png)

## Try a recording

Drag one video onto the dashboard or select **Drop rally video** to browse your files. For a quick test, download [this 10-second singles clip from RacketVision](https://huggingface.co/datasets/linfeng302/RacketVision/resolve/main/badminton/videos/match103_000.mp4?download=true). The far player wears red and the near player wears orange.

| Automatic estimates | You record |
| --- | --- |
| Shirt colors, player positions, distance, speed and court occupancy | Court corners, changes of ends, rallies, winners, shots and shuttle marks |

The hosted app processes video in your browser. Reopen the same file in the same browser to resume. The app identifies a recording by file name, size and modification time. Clearing site data removes saved matches.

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

## Development

Use Node 24 and npm from the repository root.

```sh
npm ci
npm test
npm run dev
```

The React and TypeScript client uses Vite. MediaPipe runs player detection in the browser. The optional FastAPI service runs YOLO locally. GitHub Actions checks the tests, production build and Python syntax on pull requests and pushes to `main`. Vercel deploys the client from `main`.

### Optional local YOLO service

Use Python 3.11–3.13 in a virtual environment. Run these commands from the repository root after installing the frontend dependencies.

```sh
npm run build
python -m pip install -r requirements.txt
python -m uvicorn tracker:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000 to use **Local YOLO**. This sends the file to the local process. It downloads YOLO11n weights on first use and deletes temporary footage when processing finishes. Use constant-frame-rate video for this path. Keep this single-user service on loopback.

Browser detector attribution is in public/NOTICE.txt. The optional Python service uses [Ultralytics](https://github.com/ultralytics/ultralytics).
