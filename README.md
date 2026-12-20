# ShuttleVision

[Open ShuttleVision](https://shuttlevision-fahad.vercel.app) · [Build checks](https://github.com/fahadjavaid114/ShuttleVision/actions/workflows/verify.yml)

Drop a badminton recording into the dashboard and choose **Game** or **Freestyle**. The browser automatically tracks visible players and looks for breaks between rallies. The opening screen contains no sample scores or rallies.

![Choose Game or Freestyle after adding a video](docs/dashboard.png)

## Choose a mode

| Mode | Footage | Results |
| --- | --- | --- |
| Game | Singles with a steady view of the court from behind the baseline | Four labeled singles corners, short service lines, movement estimates, heatmaps and rally clips |
| Freestyle | Casual play from other angles, with or without markings or a net | Player visibility, approximate shirt colors, positions in the picture and activity clips |

For a quick test, [download this 10-second singles clip from RacketVision](https://huggingface.co/datasets/linfeng302/RacketVision/resolve/main/badminton/videos/match103_000.mp4?download=true) and choose **Game**. The far player wears red and the near player wears orange.

Select a rally to play just that portion of the recording and see its measurements. **Full video** returns to the full recording. Clips use start and end times in the original file, so the browser can play them without copying or re-encoding your video.

## How estimates work

- Game checks multiple frames for singles sidelines, service markings and back boundaries. When those lines are unclear, the app falls back to tracking within the picture and explains which measurements are unavailable.
- The browser samples six frames per second. On a calibrated court, the bottom center of a detected person is projected onto a 5.18 by 13.4 metre floor. Player labels follow court ends. A 12 cm movement threshold reduces jitter. Gaps over 450 ms and jumps over 10 m/s are excluded from distance.
- Freestyle follows up to two people by proximity. Crossings, spectators and camera movement can affect identity and apparent movement.
- Rally boundaries come from bursts of movement separated by sustained pauses. A single burst keeps the whole recording together. Pauses, edits and players walking between points can cause missed or extra splits.
- On a calibrated court, a second pass uses Mediabunny to decode consecutive video frames. The app looks for moving bright points and links them into potential shuttle flights. Flight speed in the image, apparent contact height and receiver position help distinguish fast downward smashes from slower drop shots received near the net. Select **Review estimated shots** to inspect the footage.
- These rules are experimental. Motion blur, white clothing, partial flight paths and camera angle can lead to misses and false detections. Zero means none detected. If the browser cannot decode frames or the app cannot follow a flight, estimates are unavailable. Scoring remains outside the analysis.
- Each player's movement map uses time per square. The shot map beneath it counts estimated receiving areas on the other half, including flights without a shot classification. It combines the last visible shuttle position across the picture with the receiver's estimated depth. Actual floor contact is unknown. Each map uses its own maximum, with green for low, yellow for medium and red for high.
- Processing happens in the browser. Results last for the current recording in this tab. The automatic interface does not load earlier manual annotations.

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

The optional developer endpoint at http://127.0.0.1:8000/track accepts a multipart POST with a video file and four normalized corners as a JSON array in clockwise order from far left. The dashboard uses browser inference. It downloads YOLO11n weights on first use and deletes temporary footage when processing finishes. Use constant-frame-rate video for this path. Keep this single-user service on loopback.

Browser detector attribution is in public/NOTICE.txt. The optional Python service uses [Ultralytics](https://github.com/ultralytics/ultralytics).
