"""Run from the repository root with uvicorn tracker:app --host 127.0.0.1."""
import json
import tempfile
from pathlib import Path
from threading import Lock

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from ultralytics import YOLO

app = FastAPI()
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
busy = Lock()


def projection(corners):
    points = np.asarray(corners, dtype=np.float32)
    if (points.shape != (4, 2) or not np.isfinite(points).all()
            or points.min() < 0 or points.max() > 1
            or not cv2.isContourConvex(points) or cv2.contourArea(points) < .01):
        raise ValueError("Choose four distinct corners around the singles court.")
    return cv2.getPerspectiveTransform(points, np.float32([[0, 0], [1, 0], [1, 1], [0, 1]]))


def locate(boxes, matrix, width, height):
    players = [None, None]
    for left, top, right, bottom, confidence, label in sorted(boxes, key=lambda b: -b[4]):
        foot = np.float32([[[(left + right) / (2 * width), bottom / height]]])
        x, y = cv2.perspectiveTransform(foot, matrix)[0, 0]
        side = int(y >= .5)
        if 0 <= x <= 1 and 0 <= y <= 1 and players[side] is None:
            players[side] = [round(float(x), 5), round(float(y), 5)]
    return players


def track(path, matrix):
    video = cv2.VideoCapture(str(path))
    try:
        fps = video.get(cv2.CAP_PROP_FPS)
        if not video.isOpened() or not 1 <= fps <= 300:
            raise ValueError("Unable to read this recording. Try a constant frame rate MP4.")
        model = YOLO("yolo11n.pt")
        stride = max(1, round(fps / 6))
        frames = []
        index = 0
        while video.grab():
            if index % stride == 0:
                ok, image = video.retrieve()
                if not ok:
                    raise ValueError("Unable to decode a frame.")
                h, w = image.shape[:2]
                result = model.predict(image, classes=[0], conf=.35, verbose=False)[0]
                positions = locate(result.boxes.data.cpu().tolist(), matrix, w, h)
                frames.append({"t": round(index / fps, 4), "players": positions})
            index += 1
        if not frames:
            raise ValueError("No frames decoded.")
        return frames
    finally:
        video.release()


@app.post("/track")
def analyze(video: UploadFile = File(), corners: str = Form()):
    if not busy.acquire(blocking=False):
        raise HTTPException(409, "A recording is already being processed.")
    try:
        matrix = projection(json.loads(corners))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "recording.mp4"
            with path.open("wb") as target:
                while block := video.file.read(1024 * 1024):
                    target.write(block)
            return track(path, matrix)
    except (ValueError, TypeError) as error:
        raise HTTPException(422, str(error)) from error
    finally:
        busy.release()


if Path("dist").is_dir():
    app.mount("/", StaticFiles(directory="dist", html=True), name="dashboard")

